import { useState, useEffect } from "react";
import { jsPDF } from "jspdf";
import "./App.css";

const API_URL = https://trustshare-secure-file-sharing-system-2.onrender.com/docs

function App() {
  const [activeTab, setActiveTab] = useState("Dashboard");

  const [darkMode, setDarkMode] = useState(
    localStorage.getItem("trustshare-theme") === "dark"
  );

  useEffect(() => {
    document.body.classList.toggle("dark-mode", darkMode);

    localStorage.setItem(
      "trustshare-theme",
      darkMode ? "dark" : "light"
    );
  }, [darkMode]);

  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [showSignup, setShowSignup] = useState(false);
  const [authMode, setAuthMode] = useState("login"); // "login" | "signup" | "mfa" | "forgot"
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [adminMonitorData, setAdminMonitorData] = useState(null);

  const [files, setFiles] = useState([]);
  const [storageAnalytics, setStorageAnalytics] = useState({
    total_files: 0,
    total_storage_used: 0,
    total_storage_used_kb: 0,
    total_storage_used_mb: 0,
    local_storage: {},
    cloud_storage: {},
    storage_distribution: {}
  });
  const [sharedFiles, setSharedFiles] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedFolder, setSelectedFolder] = useState("All");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [uploadFolder, setUploadFolder] = useState("General");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [selectedRole, setSelectedRole] = useState("individual");

  const [token, setToken] = useState(
    localStorage.getItem("access_token") || ""
  );

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState(null);

  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [roleChanges, setRoleChanges] = useState({});
  const [adminView, setAdminView] = useState("users");

  const currentRole = (profile?.role || "").toLowerCase();

  const authHeaders = {
    Authorization: `Bearer ${token}`,
  };

  const formatRoleLabel = (role) => {
    const r = (role || "").toLowerCase();
    if (r === "individual") return "Individual";
    if (r === "team" || r === "teams") return "Team / Organization";
    if (r === "guest") return "Guest / External User";
    if (r === "admin") return "Admin";
    return role || "User";
  };

  const fetchNotifications = async (authToken = token) => {
    try {
      await fetch(`${API_URL}/notifications/check-expirations`, {
        method: "POST",
        headers: { Authorization: `Bearer ${authToken}` },
      });

      const response = await fetch(`${API_URL}/notifications`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (response.ok) {
        const data = await response.json();
        setNotifications(data.notifications || []);
      }
    } catch (error) {
      console.error("Error fetching notifications:", error);
    }
  };

  const handleRotateKeys = async () => {
    if (!window.confirm("Rotate Master Encryption Key for all files?")) return;
    try {
      const response = await fetch(`${API_URL}/admin/rotate-keys`, {
        method: "POST",
        headers: authHeaders,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Key rotation failed");
      setMessage(data.message);
      fetchActivityLogs();
    } catch (error) {
      setMessage(error.message);
    }
  };



  const markNotificationAsRead = async (notificationId) => {
    try {
      const response = await fetch(
        `${API_URL}/notifications/${notificationId}/read`,
        {
          method: "PUT",
          headers: authHeaders,
        }
      );

      if (response.ok) {
        fetchNotifications();
      }
    } catch (error) {
      console.error("Error updating notification:", error);
    }
  };

  // LOGIN AND SIGNUP

  const handleAuth = async () => {
    setLoading(true);
    setMessage("");

    try {
      const endpoint = showSignup ? "/register" : "/login";

      const body = showSignup
        ? { username, email, password, role: selectedRole }
        : { email, password };

      const response = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Authentication failed");
      }

      if (showSignup) {
        setMessage("Account created successfully. Please login.");
        setShowSignup(false);
        setPassword("");
      } else {
        const receivedToken = data.access_token;

        if (!receivedToken) {
          throw new Error("Login response did not contain access_token");
        }

        localStorage.setItem("access_token", receivedToken);

        setToken(receivedToken);
        setIsLoggedIn(true);
        fetchNotifications(receivedToken);
        setMessage("Login successful!");
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  // FETCH PROFILE

  const fetchProfile = async () => {
    try {
      const response = await fetch(`${API_URL}/profile`, {
        headers: authHeaders,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not load profile");
      }

      setProfile({
        username: data.username || data.user_name || data.name || "User",
        email: data.email || "",
        role: data.role || "User",
        user_id: data.user_id || data.id || null,
      });
    } catch (error) {
      setMessage(error.message);
    }
  };

  // FETCH MY FILES

  const fetchFiles = async () => {
    try {
      const response = await fetch(`${API_URL}/files`, {
        headers: authHeaders,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not load files");
      }

      setFiles(Array.isArray(data) ? data : data.files || []);

      if (!Array.isArray(data)) {
        setStorageAnalytics(data);
      }
    } catch (error) {
      setMessage(error.message);
    }
  };

  // FETCH SHARED FILES

  const fetchSharedFiles = async () => {
    try {
      const response = await fetch(`${API_URL}/files/shared`, {
        headers: authHeaders,
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 403) {
          setSharedFiles([]);
          return;
        }
        throw new Error(data.detail || "Could not load shared files");
      }

      setSharedFiles(
        Array.isArray(data)
          ? data
          : data.shared_files || data.files || []
      );
    } catch (error) {
      setMessage(error.message);
    }
  };

  // FETCH ACTIVITY LOGS

  const fetchActivityLogs = async () => {
    try {
      const response = await fetch(`${API_URL}/activity-logs`, {
        headers: authHeaders,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not load activity logs");
      }

      setActivityLogs(
        Array.isArray(data)
          ? data
          : data.activity_logs || []
      );
    } catch (error) {
      setMessage(error.message);
    }
  };

  // FETCH ALL USERS (ADMIN)

  const fetchUsers = async () => {
    try {
      const response = await fetch(`${API_URL}/admin/users`, {
        headers: authHeaders,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not load users");
      }

      setUsers(Array.isArray(data) ? data : data.users || []);
    } catch (error) {
      setMessage(error.message);
    }
  };

  const updateUserRole = async (userId) => {
    const newRole = roleChanges[userId];

    if (!newRole) {
      alert("Please select a role");
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/admin/users/${userId}/role`,
        {
          method: "PUT",
          headers: {
            ...authHeaders,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            role: newRole,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Role update failed");
      }

      alert("User role updated successfully!");

      setRoleChanges((prev) => ({
        ...prev,
        [userId]: "",
      }));

      fetchUsers();
    } catch (error) {
      alert(error.message);
    }
  };

  // LOAD DATA AFTER LOGIN

  useEffect(() => {
    if (isLoggedIn && token) {
      fetchProfile();
      fetchFiles();
      fetchActivityLogs();
    }
  }, [isLoggedIn, token]);

  useEffect(() => {
    if (isLoggedIn && token && profile?.role) {
      if (profile.role.toLowerCase() === "admin") {
        fetchUsers();
      } else {
        fetchSharedFiles();
      }
    }
  }, [isLoggedIn, token, profile?.role]);

  // UPLOAD FILE

  const handleFileUpload = async (event) => {
    const selectedFiles = Array.from(event.target.files);

    if (selectedFiles.length === 0) {
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      for (const file of selectedFiles) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("folder_name", uploadFolder || "General");

        const response = await fetch(`${API_URL}/files/upload`, {
          method: "POST",
          headers: authHeaders,
          body: formData,
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.detail || "File upload failed");
        }
      }

      setMessage("File uploaded successfully!");
      await fetchFiles();
      await fetchActivityLogs();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
      event.target.value = "";
    }
  };

  // DOWNLOAD FILE

  const handleDownload = async (file) => {
    try {
      const fileId = file.file_id || file.id;

      const response = await fetch(
        `${API_URL}/files/download/${fileId}?mode=download`,
        {
          headers: authHeaders,
        }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Download failed");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = file.filename;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 60000);

      await fetchActivityLogs();
    } catch (error) {
      setMessage(error.message);
    }
  };

  // OPEN FILE (VIEW)

  const handleOpenSharedFile = async (file) => {
    try {
      const fileId = file.file_id || file.id;

      const response = await fetch(
        `${API_URL}/files/download/${fileId}?mode=view`,
        {
          method: "GET",
          headers: authHeaders,
        }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Unable to open file");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);

      window.open(url, "_blank");

      setTimeout(() => URL.revokeObjectURL(url), 60000);

      await fetchActivityLogs();
    } catch (error) {
      setMessage(error.message);
    }
  };

  // DELETE FILE

  const handleDelete = async (filename) => {
    const confirmDelete = window.confirm(
      `Are you sure you want to delete ${filename}?`
    );

    if (!confirmDelete) {
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/files/delete/${encodeURIComponent(filename)}`,
        {
          method: "DELETE",
          headers: authHeaders,
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "File deletion failed");
      }

      setMessage(`${filename} deleted successfully`);

      await fetchFiles();
      await fetchActivityLogs();
      if (currentRole !== "admin") {
        await fetchSharedFiles();
      }
    } catch (error) {
      setMessage(error.message);
    }
  };

  // SHARE FILE (Supports Individual 1-to-1 and Team Bulk/Group)

  const handleShare = async (file) => {
    const isTeam = currentRole === "team";
    const recipientInput = prompt(
      isTeam
        ? "Enter recipient emails (comma-separated for multiple users):"
        : "Enter recipient email:"
    );

    if (!recipientInput || !recipientInput.trim()) {
      return;
    }

    const permission = prompt(
      `Select permission:
      1. View Only (Open)
      2. Download & View

Enter 1 or 2:`
    );

    if (permission !== "1" && permission !== "2") {
      setMessage("Invalid permission selected.");
      return;
    }

    const expiry = prompt(
      "Enter expiry date and time (YYYY-MM-DDTHH:MM:SS), or leave blank:"
    );

    const emailList = recipientInput
      .split(",")
      .map((e) => e.trim())
      .filter((e) => e.length > 0);

    if (emailList.length === 0) {
      setMessage("Please enter a valid email address.");
      return;
    }

    const shareData = {
      file_id: file.id,
      ...(isTeam
        ? { shared_with_emails: emailList }
        : { shared_with_email: emailList[0] }),
      permission: permission === "1" ? "view" : "download",
      expires_at:
        expiry && !isNaN(new Date(expiry).getTime())
          ? new Date(expiry).toISOString()
          : null,
    };

    try {
      const response = await fetch(`${API_URL}/files/share`, {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(shareData),
      });

      const responseText = await response.text();
      let data = {};

      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        throw new Error("Backend returned an invalid response.");
      }

      if (!response.ok) {
        throw new Error(data.detail || "Sharing failed");
      }

      setMessage("File shared successfully!");

      await fetchSharedFiles();
      await fetchActivityLogs();
    } catch (error) {
      setMessage(error.message);
    }
  };
  
  const [teamName, setTeamName] = useState("");
  const [createdTeams, setCreatedTeams] = useState([]);
  const [createdGroups, setCreatedGroups] = useState([]);
  const [targetTeamId, setTargetTeamId] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [groupTeamId, setGroupTeamId] = useState("");
  const [groupName, setGroupName] = useState("");
  const [targetGroupId, setTargetGroupId] = useState("");
  const [groupMemberEmail, setGroupMemberEmail] = useState("");
  const [shareGroupId, setShareGroupId] = useState("");
  const [shareFileId, setShareFileId] = useState("");
  const [groupSharePermission, setGroupSharePermission] = useState("view");
  const [groupShareExpiry, setGroupShareExpiry] = useState("");

  const handleCreateTeam = async () => {
    if (!teamName.trim()) return setMessage("Please enter a team name.");
    try {
      const response = await fetch(`${API_URL}/teams/create`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ name: teamName }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Team creation failed");
      setCreatedTeams((prev) => [...prev, { id: data.team_id, name: data.team_name }]);
      setTargetTeamId(String(data.team_id));
      setGroupTeamId(String(data.team_id));
      setTeamName("");
      setMessage(`Team '${data.team_name}' created! (Team ID: ${data.team_id})`);
    } catch (error) {
      setMessage(error.message);
    }
  };

  const handleAddTeamMember = async () => {
    if (!targetTeamId || !memberEmail.trim()) return setMessage("Enter Team ID and Member Email.");
    try {
      const response = await fetch(`${API_URL}/teams/${Number(targetTeamId)}/members`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ email: memberEmail.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Failed to add team member");
      setMemberEmail("");
      setMessage(`Added ${data.member_email} to Team #${data.team_id}`);
    } catch (error) {
      setMessage(error.message);
    }
  };

  const handleCreateGroup = async () => {
    if (!groupTeamId || !groupName.trim()) return setMessage("Enter Team ID and Group Name.");
    try {
      const response = await fetch(`${API_URL}/teams/groups/create`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ team_id: Number(groupTeamId), name: groupName.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Group creation failed");
      setCreatedGroups((prev) => [...prev, { id: data.group_id, name: data.group_name, team_id: data.team_id }]);
      setTargetGroupId(String(data.group_id));
      setShareGroupId(String(data.group_id));
      setGroupName("");
      setMessage(`Group '${data.group_name}' created! (Group ID: ${data.group_id})`);
    } catch (error) {
      setMessage(error.message);
    }
  };

  const handleAddGroupMember = async () => {
    if (!targetGroupId || !groupMemberEmail.trim()) return setMessage("Enter Group ID and Member Email.");
    try {
      const response = await fetch(`${API_URL}/teams/groups/members/add`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ group_id: Number(targetGroupId), email: groupMemberEmail.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Failed to add group member");
      setGroupMemberEmail("");
      setMessage(`Added ${data.member_email} to Group #${data.group_id}`);
    } catch (error) {
      setMessage(error.message);
    }
  };

  const handleShareWithGroup = async () => {
    if (!shareGroupId || !shareFileId) return setMessage("Select a File and enter Group ID.");
    try {
      const response = await fetch(`${API_URL}/files/share/group`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          group_id: Number(shareGroupId),
          file_id: Number(shareFileId),
          permission: groupSharePermission,
          expires_at: groupShareExpiry && !isNaN(new Date(groupShareExpiry).getTime())
            ? new Date(groupShareExpiry).toISOString()
            : null,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Group file sharing failed");
      setMessage(`File shared with Group #${data.group_id} (${data.shared_members} members)!`);
      await fetchActivityLogs();
    } catch (error) {
      setMessage(error.message);
    }
  };

  const [myTeams, setMyTeams] = useState([]);
  const [teamSubTab, setTeamSubTab] = useState("manage");

  const fetchMyTeams = async () => {
    try {
      const response = await fetch(`${API_URL}/teams/my`, {
        headers: authHeaders,
      });
      if (response.ok) {
        const data = await response.json();
        setMyTeams(data.teams || []);
      }
    } catch (error) {
      console.error("Error fetching teams:", error);
    }
  };

  useEffect(() => {
    if (isLoggedIn && token && profile?.role?.toLowerCase() === "team") {
      fetchMyTeams();
    }
  }, [isLoggedIn, token, profile?.role]);

  const handleRemoveTeamMember = async (teamId, memberUserId) => {
    if (!window.confirm("Remove this member from the team?")) return;
    try {
      const response = await fetch(`${API_URL}/teams/${teamId}/members/${memberUserId}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Failed to remove member");
      setMessage(data.message);
      fetchMyTeams();
    } catch (error) {
      setMessage(error.message);
    }
  };

  const handleDeleteGroup = async (groupId) => {
    if (!window.confirm(`Delete Group #${groupId}?`)) return;
    try {
      const response = await fetch(`${API_URL}/teams/groups/${groupId}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Failed to delete group");
      setMessage(data.message);
      fetchMyTeams();
    } catch (error) {
      setMessage(error.message);
    }
  };

  const handleDeleteTeamById = async (teamId) => {
    if (!window.confirm(`Delete Team #${teamId} and all its groups?`)) return;
    try {
      const response = await fetch(`${API_URL}/teams/${teamId}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Failed to delete team");
      setMessage(data.message);
      fetchMyTeams();
    } catch (error) {
      setMessage(error.message);
    }
  };

  const [deleteTeamId, setDeleteTeamId] = useState("");

  const handleDeleteTeam = async () => {
    if (!deleteTeamId) return setMessage("Please enter a Team ID to delete.");
    const confirmDelete = window.confirm(`Are you sure you want to delete Team #${deleteTeamId}?`);
    if (!confirmDelete) return;

    try {
      const response = await fetch(`${API_URL}/teams/${Number(deleteTeamId)}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Failed to delete team");

      setCreatedTeams((prev) => prev.filter((t) => String(t.id) !== String(deleteTeamId)));
      setCreatedGroups((prev) => prev.filter((g) => String(g.team_id) !== String(deleteTeamId)));
      setDeleteTeamId("");
      setMessage(data.message || "Team deleted successfully!");
    } catch (error) {
      setMessage(error.message);
    }
  };



  // LOGOUT

  const handleLogout = () => {
    localStorage.removeItem("access_token");

    setToken("");
    setIsLoggedIn(false);

    setFiles([]);
    setSharedFiles([]);
    setActivityLogs([]);
    setUsers([]);
    setProfile(null);

    setMessage("");
    setActiveTab("Dashboard");
  };

  const handleDeleteUser = async (userId) => {
  if (!window.confirm(`Are you sure you want to delete User ID ${userId}?`)) return;

  try {
    const response = await fetch(`${API_URL}/admin/users/${userId}`, {
      method: "DELETE",
      headers: authHeaders,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Failed to delete user");

    setMessage(data.message);
    setUsers(users.filter((u) => u.id !== userId));
  } catch (error) {
    setMessage(error.message);
  }
};

  const generateReportsPDF = () => {
    const doc = new jsPDF();

    const totalActivities = activityLogs.length;
    const totalUploads = activityLogs.filter(
      (log) => log.action === "UPLOAD"
    ).length;
    const totalDownloads = activityLogs.filter(
      (log) => log.action === "DOWNLOAD"
    ).length;
    const totalShares = activityLogs.filter(
      (log) => log.action === "SHARE"
    ).length;
    const totalDeletes = activityLogs.filter(
      (log) => log.action === "DELETE"
    ).length;

    const securityAlerts = notifications.filter(
      (notification) => notification.notification_type === "security"
    );

    let y = 20;

    doc.setFontSize(18);
    doc.text("TrustShare Activity & Security Report", 15, y);

    y += 15;
    doc.setFontSize(12);

    doc.text(`Total Activities: ${totalActivities}`, 15, y);
    y += 8;
    doc.text(`Total Uploads: ${totalUploads}`, 15, y);
    y += 8;
    doc.text(`Total Downloads: ${totalDownloads}`, 15, y);
    y += 8;
    doc.text(`Total Shares: ${totalShares}`, 15, y);
    y += 8;
    doc.text(`Total Deletes: ${totalDeletes}`, 15, y);
    y += 8;
    doc.text(`Total Security Alerts: ${securityAlerts.length}`, 15, y);

    y += 15;
    doc.setFontSize(14);
    doc.text("Detailed File Activity Report", 15, y);

    y += 10;
    doc.setFontSize(10);

    activityLogs.forEach((log) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }

      doc.text(`Action: ${log.action || "-"}`, 15, y);
      y += 6;
      doc.text(`File: ${log.filename || "-"}`, 15, y);
      y += 6;
      doc.text(`User ID: ${log.user_id || "-"}`, 15, y);
      y += 6;
      doc.text(`Date: ${log.timestamp || "-"}`, 15, y);
      y += 10;
    });

    if (y > 250) {
      doc.addPage();
      y = 20;
    }

    y += 5;
    doc.setFontSize(14);
    doc.text("Detailed Security Alert Report", 15, y);

    y += 10;
    doc.setFontSize(10);

    securityAlerts.forEach((alert) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }

      doc.text(`Alert: ${alert.title || "-"}`, 15, y);
      y += 6;
      doc.text(`Message: ${alert.message || "-"}`, 15, y);
      y += 6;
      doc.text(`Date: ${alert.created_at || "-"}`, 15, y);
      y += 10;
    });

    doc.save("TrustShare_Report.pdf");
  };

  // LOGIN PAGE

  if (!isLoggedIn) {
    return (
      <div className="login-container">
        <div className="login-box">
          <h1>TrustShare</h1>

          <p>Secure File Sharing Platform</p>

          <h2>{showSignup ? "Create Account" : "Welcome Back"}</h2>

          {showSignup && (
            <input
              type="text"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          )}

          {showSignup && (
            <div className="role-selection">
              <h3>Role-Based Access</h3>

              <div className="role-cards">
                <div
                  className={`role-card ${
                    selectedRole === "individual" ? "selected" : ""
                  }`}
                  onClick={() => setSelectedRole("individual")}
                >
                  <span>👤</span>
                  <p>Individual</p>
                </div>

                <div
                  className={`role-card ${
                    selectedRole === "team" ? "selected" : ""
                  }`}
                  onClick={() => setSelectedRole("team")}
                >
                  <span>👥</span>
                  <p>Team / Organization</p>
                </div>

                <div
                  className={`role-card ${
                    selectedRole === "guest" ? "selected" : ""
                  }`}
                  onClick={() => setSelectedRole("guest")}
                >
                  <span>🌐</span>
                  <p>Guest / External User</p>
                </div>
              </div>
            </div>
          )}

          <input
            type="email"
            placeholder="Email Address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <button onClick={handleAuth} disabled={loading}>
            {loading
              ? "Please wait..."
              : showSignup
              ? "Sign Up"
              : "Login"}
          </button>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "10px" }}>
            <button
              type="button"
              onClick={async () => {
                if (!email) return setMessage("Enter your email first for MFA OTP.");
                const res = await fetch(`${API_URL}/auth/send-otp?email=${encodeURIComponent(email)}&purpose=mfa`, { method: "POST" });
                const data = await res.json();
                setMessage(data.message || data.detail);
                if (res.ok) setAuthMode("mfa");
              }}
            >
              🔐 Login with Email OTP (MFA)
            </button>

            <button
              type="button"
              onClick={async () => {
                const gEmail = prompt("Enter your Google Email for OAuth2 Login:");
                if (!gEmail) return;
                const res = await fetch(`${API_URL}/auth/oauth/google`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ email: gEmail, username: gEmail.split("@")[0], role: selectedRole }),
                });
                const data = await res.json();
                if (res.ok && data.access_token) {
                  localStorage.setItem("access_token", data.access_token);
                  setToken(data.access_token);
                  setIsLoggedIn(true);
                  fetchNotifications(data.access_token);
                } else {
                  setMessage(data.detail || "Google OAuth failed");
                }
              }}
            >
              🌐 Continue with Google (OAuth2)
            </button>

            <button
              type="button"
              onClick={async () => {
                if (!email) return setMessage("Enter your email above to reset password.");
                const res = await fetch(`${API_URL}/auth/send-otp?email=${encodeURIComponent(email)}&purpose=reset`, { method: "POST" });
                const data = await res.json();
                setMessage(data.message || data.detail);
                if (res.ok) setAuthMode("forgot");
              }}
            >
              ❓ Forgot Password?
            </button>
          </div>

          {authMode === "mfa" && (
            <div style={{ marginTop: "12px" }}>
              <input type="text" placeholder="Enter 6-digit OTP" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} />
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch(`${API_URL}/auth/verify-mfa`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email, otp: otpCode }),
                  });
                  const data = await res.json();
                  if (res.ok && data.access_token) {
                    localStorage.setItem("access_token", data.access_token);
                    setToken(data.access_token);
                    setIsLoggedIn(true);
                    setAuthMode("login");
                  } else {
                    setMessage(data.detail || "Invalid OTP");
                  }
                }}
              >
                Verify OTP & Login
              </button>
            </div>
          )}

          {authMode === "forgot" && (
            <div style={{ marginTop: "12px" }}>
              <input type="text" placeholder="Enter 6-digit OTP" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} />
              <input type="password" placeholder="Enter New Password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch(`${API_URL}/auth/reset-password`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email, otp: otpCode, new_password: newPassword }),
                  });
                  const data = await res.json();
                  setMessage(data.message || data.detail);
                  if (res.ok) setAuthMode("login");
                }}
              >
                Reset Password
              </button>
            </div>
          )}

          {message && <p>{message}</p>}

          <p>
            {showSignup
              ? "Already have an account?"
              : "New to TrustShare?"}

            <span onClick={() => setShowSignup(!showSignup)}>
              {showSignup ? " Login" : " Sign Up"}
            </span>
          </p>
        </div>
      </div>
    );
  }

  // MAIN APPLICATION

  return (
    <div className="app">
      {/* SIDEBAR */}

      <aside className="sidebar">
        <h2>🔐 TrustShare</h2>

        <nav>
          {[
            "Dashboard",
            "My Files",
            ...(currentRole !== "admin" ? ["Shared Files"] : []),
            ...(profile?.role?.toLowerCase() === "team" ? ["Teams"] : []),
            "Activity",
            "Notifications",
            "Reports",
            "Settings",
            ...(currentRole === "admin" ? ["Admin Panel"] : []),
          ].map((item) => (
            <button
              key={item}
              className={activeTab === item ? "active" : ""}
              onClick={() => {
                setActiveTab(item);

                if (item === "Notifications") {
                  fetchNotifications();
                }
              }}
            >
              {item}
            </button>
          ))}
        </nav>

        <button className="logout-btn" onClick={handleLogout}>
          Logout
        </button>

        <div className="sidebar-bottom">
          <p>Secure File Sharing</p>
          <small>Version 1.0</small>
        </div>
      </aside>

      {/* MAIN CONTENT */}

      <main className="main-content">
        {/* TOPBAR */}

        <header className="topbar">
          <div>
            <h1>{activeTab}</h1>
            <p>
              Welcome to your secure workspace ({formatRoleLabel(profile?.role)}).
            </p>
          </div>

          <button
            onClick={() => setDarkMode(!darkMode)}
            className="theme-toggle"
          >
            {darkMode ? "☀️" : "🌙"}
          </button>

          <div className="profile">
            <button
              className="notification-bell"
              onClick={() => {
                setActiveTab("Notifications");
                fetchNotifications();
              }}
            >
              🔔
              {notifications.filter((n) => !n.is_read).length > 0 && (
                <span className="notification-count">
                  {notifications.filter((n) => !n.is_read).length}
                </span>
              )}
            </button>

            <span className="avatar">
              {profile?.username?.charAt(0).toUpperCase() || "U"}
            </span>

            <span>
              {profile?.username || "User"} ({formatRoleLabel(profile?.role)})
            </span>
          </div>
        </header>

        {showNotifications && (
          <div className="notification-panel">
            <h3>Notifications</h3>

            {notifications.length === 0 ? (
              <p>No notifications yet.</p>
            ) : (
              notifications.map((notification) => (
                <div
                  key={notification.id}
                  className="notification-item"
                  onClick={() => markNotificationAsRead(notification.id)}
                  style={{
                    cursor: "pointer",
                    background: notification.is_read
                      ? "transparent"
                      : "#e8f0fe",
                  }}
                >
                  <h4>{notification.title}</h4>
                  <p>{notification.message}</p>
                  <small>{notification.is_read ? "Read" : "Unread"}</small>
                </div>
              ))
            )}
          </div>
        )}

        {message && <p>{message}</p>}

        {/* DASHBOARD */}

        {activeTab === "Dashboard" && (
          <>
            <section className="welcome-card">
              <div>
                <h2>Welcome to TrustShare 👋</h2>
                <p>
                  Store, manage and share your files securely in one place.
                </p>
              </div>

              <div className="secure-icon">🔐</div>
            </section>

            <section className="stats">
              {/* Total Files */}
              <div
                className="stat-card"
                onClick={() => setActiveTab("My Files")}
                style={{ cursor: "pointer" }}
              >
                <span>📁</span>
                <h3>{files.length}</h3>
                <p>Total Files</p>
              </div>

              {/* User Management (Admin) or Current Role */}
              {currentRole === "admin" ? (
                <div
                  className="stat-card"
                  onClick={() => {
                    setActiveTab("Admin Panel");
                    setAdminView("users");
                    fetchUsers();
                  }}
                  style={{ cursor: "pointer" }}
                >
                  <span>👥</span>
                  <h3>{users.length}</h3>
                  <p>User Management</p>
                </div>
              ) : (
                <div className="stat-card">
  <span>🛡️</span>
  <h3
    style={{
      fontSize: "1.1rem",
      lineHeight: "1.3",
      wordBreak: "break-word",
      margin: "6px 0",
    }}
  >
    {formatRoleLabel(profile?.role)}
  </h3>
  <p>Active Role</p>
</div>
              )}

              {/* Shared Files */}
              <div
                className="stat-card"
                onClick={() => {
                  if (currentRole !== "admin") setActiveTab("Shared Files");
                }}
                style={{
                  cursor: currentRole !== "admin" ? "pointer" : "default",
                }}
              >
                <span>🤝</span>
                <h3>{sharedFiles.length}</h3>
                <p>Shared Files</p>
              </div>

              {/* Security Alerts */}
              <div
                className="stat-card"
                onClick={() => setActiveTab("Notifications")}
                style={{ cursor: "pointer" }}
              >
                <span>🔔</span>
                <h3>
                  {
                    notifications.filter(
                      (n) => n.notification_type === "security"
                    ).length
                  }
                </h3>
                <p>Security Alerts</p>
              </div>
            </section>

            {/* STORAGE ANALYTICS */}

            <section className="files-section storage-analytics">
              <div className="storage-heading">
                <div>
                  <h2>Storage Analytics</h2>
                  <p>Monitor your storage usage and distribution</p>
                </div>
                <span className="storage-heading-icon">▤</span>
              </div>

              <div className="storage-stats">
                <div className="storage-card total-storage">
                  <div className="storage-card-top">
                    <span>Total Storage Used</span>
                    <span className="storage-icon">▣</span>
                  </div>
                  <h3>{storageAnalytics.total_storage_used_mb} MB</h3>
                  <p>Overall storage consumption</p>
                </div>

                <div className="storage-card local-storage">
                  <div className="storage-card-top">
                    <span>Local Storage</span>
                    <span className="storage-icon">▤</span>
                  </div>
                  <h3>
                    {storageAnalytics.local_storage?.total_storage_used_mb || 0}{" "}
                    MB
                  </h3>
                  <p>Files stored locally</p>
                </div>

                <div className="storage-card cloud-storage">
                  <div className="storage-card-top">
                    <span>Cloud Storage</span>
                    <span className="storage-icon">☁</span>
                  </div>
                  <h3>
                    {storageAnalytics.cloud_storage?.total_storage_used_mb || 0}{" "}
                    MB
                  </h3>
                  <p>Files stored in cloud</p>
                </div>
              </div>

              <div className="storage-distribution">
                <div className="distribution-heading">
                  <div>
                    <h3>Storage Distribution</h3>
                    <p>Local vs Cloud storage usage</p>
                  </div>
                </div>

                <div className="distribution-details">
                  <div className="distribution-item">
                    <span className="distribution-label">
                      <span className="local-dot"></span>
                      Local Storage
                    </span>
                    <strong>
                      {storageAnalytics.storage_distribution
                        ?.local_storage_percentage || 0}
                      %
                    </strong>
                  </div>

                  <div className="distribution-item">
                    <span className="distribution-label">
                      <span className="cloud-dot"></span>
                      Cloud Storage
                    </span>
                    <strong>
                      {storageAnalytics.storage_distribution
                        ?.cloud_storage_percentage || 0}
                      %
                    </strong>
                  </div>
                </div>

                <div className="storage-progress">
                  <div
                    className="local-progress"
                    style={{
                      width: `${
                        storageAnalytics.storage_distribution
                          ?.local_storage_percentage || 0
                      }%`,
                    }}
                  ></div>

                  <div
                    className="cloud-progress"
                    style={{
                      width: `${
                        storageAnalytics.storage_distribution
                          ?.cloud_storage_percentage || 0
                      }%`,
                    }}
                  ></div>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === "Teams" && profile?.role?.toLowerCase() === "team" && (
          <section className="files-section">
            <h2>👥 Teams & Group Management</h2>
            <div style={{ display: "flex", gap: "10px", marginBottom: "15px" }}>
    <button onClick={() => setTeamSubTab("manage")}>
      ➕ Create & Share
    </button>
    <button onClick={() => { setTeamSubTab("list"); fetchMyTeams(); }}>
      📋 View Teams & Members ({myTeams.length})
    </button>
  </div>
            <div style={{ marginBottom: "20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3>📋 My Teams, Groups & Members</h3>
                <button onClick={fetchMyTeams}>🔄 Refresh</button>
              </div>

              {myTeams.length === 0 ? (
                <p>No teams found yet. Create one below!</p>
              ) : (
                myTeams.map((t) => (
                  <div
                    key={t.team_id}
                    className="file-item"
                    style={{ flexDirection: "column", alignItems: "flex-start", gap: "8px", marginBottom: "12px" }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                      <strong>
                        🏢 {t.team_name} (Team ID: #{t.team_id}) — {t.is_lead ? "Team Lead" : "Member"}
                      </strong>
                      {t.is_lead && (
                        <button onClick={() => handleDeleteTeamById(t.team_id)}>
                          🗑️ Delete Team
                        </button>
                      )}
                    </div>

                    <div>
                      <strong>👥 Team Members ({t.members.length}):</strong>
                      <ul style={{ margin: "5px 0" }}>
                        {t.members.map((m) => (
                          <li key={m.user_id} style={{ marginBottom: "4px" }}>
                            {m.username} ({m.email}) [{m.member_role}]
                            {t.is_lead && m.user_id !== profile?.user_id && (
                              <button
                                onClick={() => handleRemoveTeamMember(t.team_id, m.user_id)}
                                style={{ marginLeft: "10px", padding: "2px 8px" }}
                              >
                                Remove
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div style={{ width: "100%" }}>
                      <strong>🗂️ Groups ({t.groups.length}):</strong>
                      {t.groups.length === 0 ? (
                        <p style={{ margin: "4px 0" }}>No groups created yet.</p>
                      ) : (
                        t.groups.map((g) => (
                          <div
                            key={g.group_id}
                            style={{ padding: "8px", marginTop: "6px", border: "1px solid #ccc", borderRadius: "6px" }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                              <strong>
                                Group: {g.group_name} (Group ID: #{g.group_id})
                              </strong>
                              {t.is_lead && (
                                <button onClick={() => handleDeleteGroup(g.group_id)}>
                                  🗑️ Delete Group
                                </button>
                              )}
                            </div>
                            <small>
                              Members:{" "}
                              {g.members.length > 0
                                ? g.members.map((gm) => `${gm.username} (${gm.email})`).join(", ")
                                : "No members in this group"}
                            </small>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
            <p>Create teams, add members, create groups, and share files with an entire group.</p>

            

            <div className="file-item" style={{ flexDirection: "column", alignItems: "flex-start", gap: "10px" }}>
              <h3>1. Create a New Team</h3>
              <input type="text" placeholder="Enter Team Name" value={teamName} onChange={(e) => setTeamName(e.target.value)} className="search-input" />
              <button onClick={handleCreateTeam}>Create Team</button>
            </div>

            <div className="file-item" style={{ flexDirection: "column", alignItems: "flex-start", gap: "10px" }}>
              <h3>2. Add Team Member</h3>
              <input type="text" placeholder="Team ID" value={targetTeamId} onChange={(e) => setTargetTeamId(e.target.value)} className="search-input" />
              <input type="email" placeholder="Team User Email" value={memberEmail} onChange={(e) => setMemberEmail(e.target.value)} className="search-input" />
              <button onClick={handleAddTeamMember}>Add Member</button>
            </div>

            <div className="file-item" style={{ flexDirection: "column", alignItems: "flex-start", gap: "10px" }}>
              <h3>3. Create Team Group</h3>
              <input type="text" placeholder="Team ID" value={groupTeamId} onChange={(e) => setGroupTeamId(e.target.value)} className="search-input" />
              <input type="text" placeholder="Group Name" value={groupName} onChange={(e) => setGroupName(e.target.value)} className="search-input" />
              <button onClick={handleCreateGroup}>Create Group</button>
            </div>

            <div className="file-item" style={{ flexDirection: "column", alignItems: "flex-start", gap: "10px" }}>
              <h3>4. Add Member to Group</h3>
              <input type="number" placeholder="Group ID" value={targetGroupId} onChange={(e) => setTargetGroupId(e.target.value)} className="search-input" />
              <input type="email" placeholder="Team Member Email" value={groupMemberEmail} onChange={(e) => setGroupMemberEmail(e.target.value)} className="search-input" />
              <button onClick={handleAddGroupMember}>Add to Group</button>
            </div>

            <div className="file-item" style={{ flexDirection: "column", alignItems: "flex-start", gap: "10px" }}>
              <h3>5. Share File with Group</h3>
              <div className="file-item" style={{ flexDirection: "column", alignItems: "flex-start", gap: "10px" }}>
              <h3>6. Delete Team</h3>
              <input
                type="number"
                placeholder="Enter Team ID to delete"
                value={deleteTeamId}
                onChange={(e) => setDeleteTeamId(e.target.value)}
                className="search-input"
              />
              <button onClick={handleDeleteTeam}>🗑️ Delete Team</button>
            </div>
              <input type="number" placeholder="Group ID" value={shareGroupId} onChange={(e) => setShareGroupId(e.target.value)} className="search-input" />
              <select value={shareFileId} onChange={(e) => setShareFileId(e.target.value)} className="search-input">
                <option value="">-- Select Your File --</option>
                {files.filter((f) => f.uploaded_by === profile?.user_id).map((f) => (
                  <option key={f.id} value={f.id}>{f.filename} (ID: {f.id})</option>
                ))}
              </select>
              <select value={groupSharePermission} onChange={(e) => setGroupSharePermission(e.target.value)} className="search-input">
                <option value="view">View Only (Open)</option>
                <option value="download">Download & View</option>
              </select>
              <input type="datetime-local" value={groupShareExpiry} onChange={(e) => setGroupShareExpiry(e.target.value)} className="search-input" />
              <button onClick={handleShareWithGroup}>Share with Group</button>
            </div>
          </section>
        )}

        {/* MY FILES */}

        {activeTab === "My Files" && (
          <section className="files-section">
            <div className="section-heading">
              <div>
                <h2>My Files</h2>

                <input
                  type="text"
                  placeholder="🔍 Search files by name..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="search-input"
                />

                <div style={{ display: "flex", gap: "10px", marginTop: "8px" }}>
                  <select
                    value={selectedFolder}
                    onChange={(e) => setSelectedFolder(e.target.value)}
                    className="search-input"
                  >
                    <option value="All">📁 All Folders</option>
                    {[...new Set(files.map((f) => f.folder_name || "General"))].map((fld) => (
                      <option key={fld} value={fld}>📁 {fld}</option>
                    ))}
                  </select>

                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="search-input"
                  >
                    <option value="All">🏷️ All Categories</option>
                    <option value="Documents">📄 Documents</option>
                    <option value="Images">🖼️ Images</option>
                    <option value="Videos">🎬 Videos</option>
                    <option value="Audio">🎵 Audio</option>
                    <option value="Others">📦 Others</option>
                  </select>
                </div>

                <p>
                  {currentRole === "admin"
                    ? "Zero-Knowledge Mode: View metadata and remove policy-violating files."
                    : currentRole === "guest"
                    ? "Guest Access: View files shared with you."
                    : "Upload, open, download, share, and manage your encrypted files."}
                </p>
              </div>

              {["individual", "team"].includes(currentRole) && (
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <input
                    type="text"
                    placeholder="📁 Folder name (e.g. Work)"
                    value={uploadFolder}
                    onChange={(e) => setUploadFolder(e.target.value)}
                    className="search-input"
                    style={{ maxWidth: "180px", margin: 0 }}
                  />

                  <label className="upload-button">
                    + Upload File
                    <input
                      type="file"
                      multiple
                      hidden
                      onChange={handleFileUpload}
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="file-list">
              {files.length === 0 ? (
                <div className="empty-state">
                  <div>📂</div>
                  <h3>No files available</h3>
                  <p>
                    {["individual", "team"].includes(currentRole)
                      ? "Click Upload File to select your files."
                      : "No files assigned to your account."}
                  </p>
                </div>
              ) : (
                files
                  .filter((file) => {
                    const matchesName = file.filename
                      .toLowerCase()
                      .includes(searchTerm.toLowerCase());
                    const matchesFolder =
                      selectedFolder === "All" ||
                      (file.folder_name || "General") === selectedFolder;
                    const matchesCategory =
                      selectedCategory === "All" ||
                      (file.category || "Others") === selectedCategory;
                    return matchesName && matchesFolder && matchesCategory;
                  })
                  .map((file) => {
                    const isOwner = file.uploaded_by === profile?.user_id;
                    const sharedMeta = sharedFiles.find(
                      (sf) => sf.file_id === file.id
                    );
                    const canDownload =
                      isOwner || sharedMeta?.permission === "download";

                    return (
                      <div className="file-item" key={file.id}>
                        <span>
                          📄 {file.filename} <strong>(v{file.version || 1})</strong> — 📁 {file.folder_name || "General"} | 🏷️ {file.category || "Others"}
                        </span>

                        <div>
                          {/* Open (View): Allowed for Individual, Team, Guest; Blocked for Admin */}
                          {currentRole !== "admin" && (
                            <button
                              onClick={() => handleOpenSharedFile(file)}
                            >
                              👁️ Open
                            </button>
                          )}

                          {/* Download: Allowed for Individual/Team owners or if shared with download permission */}
                          {currentRole !== "admin" && canDownload && (
                            <button
                              onClick={() => handleDownload(file)}
                              style={{ marginLeft: "10px" }}
                            >
                              ⬇️ Download
                            </button>
                          )}

                          {/* Share & Revoke: Allowed only for Individual & Team owners */}
                          {["individual", "team"].includes(currentRole) &&
                            isOwner && (
                              <>
                                <button
                                  onClick={() => handleShare(file)}
                                  style={{ marginLeft: "10px" }}
                                >
                                  🤝 Share
                                </button>
                              </>
                            )}

                          {/* Delete: Allowed for Individual/Team owners and Admin */}
                          {((["individual", "team"].includes(currentRole) &&
                            isOwner) ||
                            currentRole === "admin") && (
                            <button
                              onClick={() => handleDelete(file.filename)}
                              style={{ marginLeft: "10px" }}
                            >
                              🗑️ Delete
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </section>
        )}

        {/* SHARED FILES */}

        {activeTab === "Shared Files" && (
          <section className="files-section">
            <h2>Shared Files</h2>

            {sharedFiles.length === 0 ? (
              <div className="empty-state">
                <div>🤝</div>
                <h3>No shared files yet</h3>
              </div>
            ) : (
              <div className="file-list">
                {sharedFiles.map((file) => (
                  <div className="file-item" key={file.file_id}>
                    <div>
                      <h3>📄 {file.filename}</h3>
                      <p>File ID: {file.file_id}</p>
                      <p>
                        Permission:{" "}
                        {file.permission === "download"
                          ? "View & Download"
                          : "View Only"}
                      </p>
                      <p>Shared By User ID: {file.shared_by_user_id}</p>
                      <p>
                        Expires At: {file.expires_at || "Never expires"}
                      </p>

                      <div>
                        {/* Open (View) available for Individual, Team, and Guest */}
                        <button onClick={() => handleOpenSharedFile(file)}>
                          👁️ Open
                        </button>

                        {/* Download available for Individual, Team, and Guest ONLY if permission === "download" */}
                        {["individual", "team", "guest"].includes(
                          currentRole
                        ) &&
                          file.permission === "download" && (
                            <button
                              onClick={() => handleDownload(file)}
                              style={{ marginLeft: "10px" }}
                            >
                              ⬇️ Download
                            </button>
                          )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )} 

        {/* ACTIVITY */}
 
        {activeTab === "Activity" && (
          <section className="files-section">
            <h2>Activity Details</h2>

            {activityLogs.length === 0 ? (
              <div className="empty-state">
                <h3>No activity found</h3>
              </div>
            ) : (
              <div className="activity-list">
                {/* HEADER */}
                <div className="activity-row activity-header">
                  <span>Action</span>
                  <span>File Name</span>
                  <span>User ID</span>
                  <span>Time</span>
                  <span>Date</span>
                </div>

                {/* ACTIVITY DATA */}
                {activityLogs.map((log, index) => (
                  <div className="activity-row" key={log.id || index}>
                    <span>{log.action || "N/A"}</span>
                    <span>{log.filename || "N/A"}</span>
                    <span>{log.user_id || "N/A"}</span>

                    <span>
                      {log.timestamp
                        ? new Date(log.timestamp).toLocaleTimeString("en-IN", {
                            timeZone: "Asia/Kolkata",
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })
                        : "N/A"}
                    </span>

                    <span>
                      {log.timestamp
                        ? new Date(log.timestamp).toLocaleDateString("en-IN", {
                            timeZone: "Asia/Kolkata",
                          })
                        : "N/A"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* NOTIFICATIONS PAGE */}

        {activeTab === "Notifications" && (
          <section className="files-section notification-page">
            <h2>🔔 My Notifications</h2>

            {notifications.length === 0 ? (
              <div className="empty-state">
                <h3>No notifications yet</h3>
              </div>
            ) : (
              <div className="file-list">
                {notifications.map((notification) => (
                  <div
                    key={notification.id}
                    className={`file-item notification-card
                      ${!notification.is_read ? "unread" : "read"}
                      ${
                        notification.notification_type === "security"
                          ? "security"
                          : ""
                      }
                    `}
                  >
                    <h3>{notification.title}</h3>

                    <p>
                      <strong>Message:</strong> {notification.message}
                    </p>

                    <p>
                      <strong>Type:</strong> {notification.notification_type}
                    </p>

                    <p>
                      <strong>Status:</strong>{" "}
                      {notification.is_read ? "Read" : "Unread"}
                    </p>

                    <p>
                      <strong>Date:</strong>{" "}
                      {notification.created_at
                        ? new Date(notification.created_at).toLocaleDateString(
                            "en-IN",
                            { timeZone: "Asia/Kolkata" }
                          )
                        : "N/A"}
                    </p>

                    <p>
                      <strong>Time:</strong>{" "}
                      {notification.created_at
                        ? new Date(notification.created_at).toLocaleTimeString(
                            "en-IN",
                            { timeZone: "Asia/Kolkata" }
                          )
                        : "N/A"}
                    </p>

                    {!notification.is_read && (
                      <button
                        onClick={() =>
                          markNotificationAsRead(notification.id)
                        }
                      >
                        Mark as Read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* REPORTS */}

        {activeTab === "Reports" && (
          <section className="files-section">
            <h2>Activity Reports</h2>

            <button onClick={generateReportsPDF}>
              Download PDF Report
            </button>

            <div className="file-list">
              <div className="file-item">
                <h3>Total Activities</h3>
                <p>{activityLogs.length}</p>
              </div>

              <div className="file-item">
                <h3>Total Uploads</h3>
                <p>
                  {
                    activityLogs.filter((log) => log.action === "UPLOAD")
                      .length
                  }
                </p>
              </div>

              <div className="file-item">
                <h3>Total Downloads</h3>
                <p>
                  {
                    activityLogs.filter((log) => log.action === "DOWNLOAD")
                      .length
                  }
                </p>
              </div>

              <div className="file-item">
                <h3>Total Shares</h3>
                <p>
                  {
                    activityLogs.filter((log) => log.action === "SHARE")
                      .length
                  }
                </p>
              </div>

              <div className="file-item">
                <h3>Total Deletes</h3>
                <p>
                  {
                    activityLogs.filter((log) => log.action === "DELETE")
                      .length
                  }
                </p>
              </div>

              <div className="file-item">
                <h3>Total Security Alerts</h3>
                <p>
                  {
                    notifications.filter(
                      (n) => n.notification_type === "security"
                    ).length
                  }
                </p>
              </div>
            </div>

            <h2>Detailed File Activity Report</h2>

            {activityLogs.length === 0 ? (
              <p>No activity records found.</p>
            ) : (
              <div className="file-list">
                {activityLogs.map((log, index) => (
                  <div className="file-item" key={log.id || index}>
                    <h3>📌 {log.action}</h3>
                    <p>File: {log.filename || "N/A"}</p>
                    <p>User ID: {log.user_id || "N/A"}</p>
                    <p>
                      Date & Time:{" "}
                      {log.timestamp
                        ? new Date(log.timestamp).toLocaleString("en-IN", {
                            timeZone: "Asia/Kolkata",
                          }) + " IST"
                        : "N/A"}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <h2>Detailed Security Alert Report</h2>

            {notifications.filter((n) => n.notification_type === "security")
              .length === 0 ? (
              <p>No security alerts found.</p>
            ) : (
              <div className="file-list">
                {notifications
                  .filter((n) => n.notification_type === "security")
                  .map((n) => (
                    <div className="file-item" key={n.id}>
                      <h3>🔒 {n.title}</h3>
                      <p>{n.message}</p>
                      <p>
                        Date & Time:{" "}
                        {n.created_at
                          ? new Date(n.created_at).toLocaleString("en-IN", {
                              timeZone: "Asia/Kolkata",
                            }) + " IST"
                          : "N/A"}
                      </p>
                    </div>
                  ))}
              </div>
            )}
          </section>
        )}

        {/* ADMIN PANEL */}

        {activeTab === "Admin Panel" && currentRole === "admin" && (
          <section className="files-section">
            <h2>🛡️ Admin Panel</h2>
            <div style={{ marginBottom: "15px" }}>
              <button type="button" onClick={handleRotateKeys}>
                🔑 Rotate Master Encryption Key
              </button>

              <button
                type="button"
                style={{ marginLeft: "10px" }}
                onClick={async () => {
                  const res = await fetch(`${API_URL}/admin/system-monitoring`, { headers: authHeaders });
                  if (res.ok) setAdminMonitorData(await res.json());
                }}
              >
                🖥️ System Monitoring & Sharing Reports
              </button>

              {adminMonitorData && (
                <div className="file-item" style={{ flexDirection: "column", alignItems: "flex-start", marginTop: "12px" }}>
                  <h4>🖥️ System Status: {adminMonitorData.system_status}</h4>
                  <p>
                    Users: {adminMonitorData.metrics?.total_users} | Files: {adminMonitorData.metrics?.total_files} |
                    Shares: {adminMonitorData.metrics?.total_shares} | Teams: {adminMonitorData.metrics?.total_teams} |
                    Alerts: {adminMonitorData.metrics?.security_alerts}
                  </p>
                  <h5>📊 Recent Sharing Reports:</h5>
                  {(adminMonitorData.sharing_reports || []).map((sr) => (
                    <small key={sr.share_id}>
                      • {sr.filename}: {sr.shared_by} ➡️ {sr.shared_with} ({sr.permission})
                    </small>
                  ))}
                </div>
              )}

            </div>

            <section className="stats">
              <div
                className="stat-card"
                onClick={() => {
                  setAdminView("users");
                  fetchUsers();
                }}
                style={{ cursor: "pointer" }}
              >
                <span>👥</span>
                <h3>{users.length}</h3>
                <p>User Management</p>
              </div>

              <div
                className="stat-card"
                onClick={() => {
                  setAdminView("files");
                  fetchFiles();
                }}
                style={{ cursor: "pointer" }}
              >
                <span>📁</span>
                <h3>{files.length}</h3>
                <p>Total Files</p>
              </div>

              <div
                className="stat-card"
                onClick={() => {
                  setAdminView("activity");
                  fetchActivityLogs();
                }}
                style={{ cursor: "pointer" }}
              >
                <span>📊</span>
                <h3>{activityLogs.length}</h3>
                <p>Activity Logs</p>
              </div>
            </section>

            {/* USER LIST */}

            {adminView === "users" && (
              <>
                <h2>All Users</h2>

                <input
                  type="text"
                  placeholder="Search by username or email..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="search-input"
                />

                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="search-input"
                >
                  <option value="all">All Roles</option>
                  <option value="admin">Admin</option>
                  <option value="individual">Individual</option>
                  <option value="team">Team / Organization</option>
                  <option value="guest">Guest / External User</option>
                </select>

                <div className="file-list">
                  {users
                    .filter((user) => {
                      const matchesSearch =
                        `${user.username || ""} ${user.email || ""}`
                          .toLowerCase()
                          .includes(userSearch.toLowerCase());

                      const matchesRole =
                        roleFilter === "all" ||
                        (user.role || "").toLowerCase() === roleFilter;

                      return matchesSearch && matchesRole;
                    })
                    .map((user) => (
                      <div className="file-item" key={user.id}>
                        <div>
                          <h3>👤 {user.username}</h3>
                          <p>Email: {user.email}</p>
                          <p>Current Role: {formatRoleLabel(user.role)}</p>
                          <p>User ID: {user.id}</p>

                          <select
                            className="search-input"
                            value={roleChanges[user.id] || user.role}
                            disabled={user.role?.toLowerCase() === "admin"}
                            onChange={(e) =>
                              setRoleChanges((prev) => ({
                                ...prev,
                                [user.id]: e.target.value,
                              }))
                            }
                          >
                            <option value="individual">Individual</option>
                            <option value="team">Team / Organization</option>
                            <option value="guest">Guest / External User</option>
                          </select>

                          <button
                            className="action-btn"
                            disabled={user.role?.toLowerCase() === "admin"}
                            onClick={() => updateUserRole(user.id)}
                          >
                            Update Role
                          </button>
                          {user.role?.toLowerCase() !== "admin" && (
                            <button
                              className="action-btn"
                              style={{
                                backgroundColor: "#dc3545",
                                color: "white",
                                marginLeft: "10px",
                              }}
                              onClick={() => handleDeleteUser(user.id)}
                            >
                              🗑️ Delete User
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </>
            )}

            {/* FILE LIST (Zero-Knowledge Metadata & Policy Delete) */}

            {adminView === "files" && (
              <>
                <h2>All Uploaded Files (Zero-Knowledge Metadata)</h2>

                <div className="file-list">
                  {files.map((file, index) => (
                    <div className="file-item" key={file.id || index}>
                      <div>
                        <h3>📄 {file.filename}</h3>
                        <p>File ID: {file.id}</p>
                        <p>Uploaded By: {file.uploaded_by || "N/A"}</p>
                        <p>
                          Uploaded At:{" "}
                          {file.uploaded_at
                            ? new Date(file.uploaded_at).toLocaleString()
                            : "N/A"}
                        </p>
                        <button
                          onClick={() => handleDelete(file.filename)}
                          style={{ marginTop: "8px" }}
                        >
                          🗑️ Delete (Policy Violation)
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* ACTIVITY LIST */}

            {adminView === "activity" && (
              <>
                <h2>All Activity Logs</h2>

                <div className="file-list">
                  {activityLogs.map((log, index) => (
                    <div className="file-item" key={log.id || index}>
                      <div>
                        <h3>
                          📌 {log.action || log.activity || "Activity"}
                        </h3>
                        <p>
                          👤 User: {log.username || log.user_id || "N/A"}
                        </p>
                        <p>📄 File: {log.filename || "N/A"}</p>
                        <p>
                          🕒 Time:{" "}
                          {log.timestamp
                            ? new Date(log.timestamp).toLocaleString()
                            : "N/A"}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        {/* SETTINGS */}

        {activeTab === "Settings" && (
          <section className="files-section">
            <h2>Account Settings</h2>

            <div className="file-list">
              <div className="file-item">
                <span>👤 Profile Name</span>
                <strong>{profile?.username || "User"}</strong>
              </div>

              <div className="file-item">
                <span>📧 Email Address</span>
                <strong>{profile?.email || "Not available"}</strong>
              </div>

              <div className="file-item">
                <span>🔐 Role</span>
                <strong>{formatRoleLabel(profile?.role)}</strong>
              </div>

              <div className="file-item">
                <span>🆔 User ID</span>
                <strong>{profile?.user_id || "N/A"}</strong>
              </div>
            </div>

            <h2>Detailed File Activity Report</h2>

            {activityLogs.length === 0 ? (
              <p>No activity records found.</p>
            ) : (
              <div className="file-list">
                {activityLogs.map((log, index) => (
                  <div className="file-item" key={log.id || index}>
                    <h3>📌 {log.action}</h3>

                    <p>File: {log.filename || "N/A"}</p>

                    <p>User ID: {log.user_id || "N/A"}</p>

                    <p>
                      Date & Time:{" "}
                      {log.timestamp
                        ? new Date(log.timestamp).toLocaleString("en-IN", {
                            timeZone: "Asia/Kolkata",
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                            hour12: true,
                          }) + " IST"
                        : "N/A"}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <h2>Detailed Security Alert Report</h2>

            {notifications.filter((n) => n.notification_type === "security")
              .length === 0 ? (
              <p>No security alerts found.</p>
            ) : (
              <div className="file-list">
                {notifications
                  .filter((n) => n.notification_type === "security")
                  .map((n) => (
                    <div className="file-item" key={n.id}>
                      <h3>🔒 {n.title}</h3>
                      <p>{n.message}</p>
                      <p>
                        Date & Time:{" "}
                        {n.created_at
                          ? new Date(n.created_at).toLocaleString("en-IN", {
                              timeZone: "Asia/Kolkata",
                            }) + " IST"
                          : "N/A"}
                      </p>
                    </div>
                  ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default App;

