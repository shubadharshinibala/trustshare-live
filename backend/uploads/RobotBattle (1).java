import java.util.*;
import java.io.*;

public class RobotBattle {
    static class Robot {
        String id;
        char team;
        int r, c;
        int dir; // 0: north, 1: east, 2: south, 3: west
        int strength;
        String commands;
        boolean alive = true;

        Robot(String id, int r, int c, int dir, int strength, String commands) {
            this.id = id;
            this.team = id.charAt(0);
            this.r = r;
            this.c = c;
            this.dir = dir;
            this.strength = strength;
            this.commands = commands;
        }
    }

    static int[] dr = {-1, 0, 1, 0};
    static int[] dc = {0, 1, 0, -1};

    static int parseDir(String s) {
        s = s.toLowerCase().trim();
        if (s.startsWith("n")) return 0;
        if (s.startsWith("e")) return 1;
        if (s.startsWith("s")) return 2;
        if (s.startsWith("w")) return 3;
        return 1;
    }

    static String dirToString(int d) {
        switch (d) {
            case 0: return "north";
            case 1: return "east";
            case 2: return "south";
            case 3: return "west";
            default: return "east";
        }
    }

    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        List<String> lines = new ArrayList<>();
        while (sc.hasNextLine()) {
            String line = sc.nextLine().trim();
            if (!line.isEmpty()) {
                lines.add(line);
            }
        }
        sc.close();

        if (lines.isEmpty()) return;

        int idx = 0;
        String[] dims = lines.get(idx++).split("\\s+");
        int R = Integer.parseInt(dims[0]);
        int C = Integer.parseInt(dims[1]);

        char[][] grid = new char[R][C];
        Map<String, int[]> robotStart = new LinkedHashMap<>();

        for (int i = 0; i < R; i++) {
            String rowLine = lines.get(idx++);
            String[] tokens = rowLine.split("\\s+");
            if (tokens.length == C) {
                for (int j = 0; j < C; j++) {
                    String tok = tokens[j];
                    if (tok.equals("#")) {
                        grid[i][j] = '#';
                    } else if (tok.startsWith("C")) {
                        grid[i][j] = 'C';
                    } else if (tok.equals(".")) {
                        grid[i][j] = '.';
                    } else {
                        grid[i][j] = '.';
                        robotStart.put(tok, new int[]{i, j});
                    }
                }
            } else {
                // Fallback character-by-character parsing
                int col = 0;
                for (int k = 0; k < rowLine.length() && col < C; k++) {
                    char ch = rowLine.charAt(k);
                    if (ch == ' ') continue;
                    if (ch == '#') {
                        grid[i][col++] = '#';
                    } else if (ch == '.') {
                        grid[i][col++] = '.';
                    } else if (ch == 'C') {
                        grid[i][col++] = 'C';
                        while (k + 1 < rowLine.length() && Character.isDigit(rowLine.charAt(k + 1))) k++;
                    } else if (Character.isLetter(ch)) {
                        StringBuilder sb = new StringBuilder();
                        sb.append(ch);
                        while (k + 1 < rowLine.length() && Character.isDigit(rowLine.charAt(k + 1))) {
                            sb.append(rowLine.charAt(++k));
                        }
                        grid[i][col] = '.';
                        robotStart.put(sb.toString(), new int[]{i, col});
                        col++;
                    }
                }
            }
        }

        List<String> robotIds = new ArrayList<>();
        if (idx < lines.size()) {
            String[] ids = lines.get(idx++).split("[,\\s]+");
            for (String id : ids) {
                if (!id.isEmpty()) robotIds.add(id);
            }
        }

        int N = robotIds.size();
        Map<String, String> cmdMap = new HashMap<>();
        Map<String, Integer> dirMap = new HashMap<>();
        Map<String, Integer> strMap = new HashMap<>();

        while (idx < lines.size()) {
            String line = lines.get(idx++);
            String[] parts = line.split("\\s+");
            if (parts.length == 1 && robotIds.contains(parts[0])) {
                continue;
            }
            if (parts.length >= 2 && robotIds.contains(parts[0])) {
                String id = parts[0];
                String val = parts[1].toLowerCase();
                if (val.equals("north") || val.equals("south") || val.equals("east") || val.equals("west")) {
                    dirMap.put(id, parseDir(val));
                } else {
                    cmdMap.put(id, parts[1]);
                }
            } else if (parts.length == 1 && parts[0].matches("[FLRflr]+")) {
                // Commands listed in order of robotIds
                for (String id : robotIds) {
                    if (!cmdMap.containsKey(id)) {
                        cmdMap.put(id, parts[0].toUpperCase());
                        break;
                    }
                }
            }
        }

        List<Robot> robots = new ArrayList<>();
        int maxSteps = 0;
        for (String id : robotIds) {
            int[] pos = robotStart.getOrDefault(id, new int[]{0, 0});
            int d = dirMap.getOrDefault(id, 1);
            String cmds = cmdMap.getOrDefault(id, "");
            int s = strMap.getOrDefault(id, 1);
            robots.add(new Robot(id, pos[0], pos[1], d, s, cmds));
            maxSteps = Math.max(maxSteps, cmds.length());
        }

        for (int step = 0; step < maxSteps; step++) {
            for (Robot rob : robots) {
                if (!rob.alive || step >= rob.commands.length()) continue;
                char cmd = rob.commands.charAt(step);
                if (cmd == 'L') {
                    rob.dir = (rob.dir + 3) % 4;
                } else if (cmd == 'R') {
                    rob.dir = (rob.dir + 1) % 4;
                }
                int nr = rob.r + dr[rob.dir];
                int nc = rob.c + dc[rob.dir];
                if (nr >= 0 && nr < R && nc >= 0 && nc < C && grid[nr][nc] != '#') {
                    rob.r = nr;
                    rob.c = nc;
                }
            }

            // Collectibles check
            for (Robot rob : robots) {
                if (!rob.alive) continue;
                if (grid[rob.r][rob.c] == 'C') {
                    rob.strength += 1;
                    grid[rob.r][rob.c] = '.';
                }
            }

            // Cell Battles
            Map<String, List<Robot>> cellMap = new HashMap<>();
            for (Robot rob : robots) {
                if (!rob.alive) continue;
                String key = rob.r + "," + rob.c;
                cellMap.computeIfAbsent(key, k -> new ArrayList<>()).add(rob);
            }

            for (List<Robot> cellRobots : cellMap.values()) {
                if (cellRobots.size() <= 1) continue;
                Map<Character, Integer> teamStr = new HashMap<>();
                for (Robot rob : cellRobots) {
                    teamStr.put(rob.team, teamStr.getOrDefault(rob.team, 0) + rob.strength);
                }
                if (teamStr.size() > 1) {
                    int maxTeamStr = -1;
                    char bestTeam = ' ';
                    boolean tie = false;
                    for (Map.Entry<Character, Integer> entry : teamStr.entrySet()) {
                        if (entry.getValue() > maxTeamStr) {
                            maxTeamStr = entry.getValue();
                            bestTeam = entry.getKey();
                            tie = false;
                        } else if (entry.getValue() == maxTeamStr) {
                            tie = true;
                        }
                    }
                    for (Robot rob : cellRobots) {
                        if (tie || rob.team != bestTeam) {
                            rob.alive = false;
                        } else {
                            rob.strength += 1;
                        }
                    }
                }
            }
        }

        List<String> survivors = new ArrayList<>();
        for (Robot rob : robots) {
            if (rob.alive) {
                survivors.add(rob.id);
            }
        }

        if (survivors.isEmpty()) {
            System.out.println("None");
        } else {
            System.out.println(String.join(" ", survivors));
        }
    }
}
