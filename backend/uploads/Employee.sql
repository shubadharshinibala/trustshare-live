-- ==========================
-- DDL COMMANDS
-- ==========================

CREATE DATABASE EmployeeDB;
USE EmployeeDB;

CREATE TABLE Employee(
    EmpID INT PRIMARY KEY,
    EmpName VARCHAR(50),
    Department VARCHAR(30),
    Salary DECIMAL(10,2)
);

ALTER TABLE Employee
ADD Email VARCHAR(50);

DESC Employee;

-- ==========================
-- DML COMMANDS
-- ==========================

INSERT INTO Employee
VALUES
(101,'Arun','IT',35000,'arun@gmail.com'),
(102,'Priya','HR',42000,'priya@gmail.com'),
(103,'Kavin','Finance',38000,'kavin@gmail.com');

UPDATE Employee
SET Salary = 45000
WHERE EmpID = 102;

DELETE FROM Employee
WHERE EmpID = 103;

-- ==========================
-- DQL COMMANDS
-- ==========================

SELECT * FROM Employee;

SELECT EmpName, Salary
FROM Employee
WHERE Salary > 30000;

-- ==========================
-- TCL COMMANDS
-- ==========================

START TRANSACTION;

INSERT INTO Employee
VALUES
(104,'Divya','Marketing',40000,'divya@gmail.com');

SAVEPOINT S1;

UPDATE Employee
SET Salary = 41000
WHERE EmpID = 104;

ROLLBACK TO S1;

COMMIT;

-- ==========================
-- DCL COMMANDS
-- ==========================

CREATE USER 'empuser'@'localhost'
IDENTIFIED BY 'emp123';

GRANT SELECT, INSERT
ON EmployeeDB.Employee
TO 'empuser'@'localhost';

REVOKE INSERT
ON EmployeeDB.Employee
FROM 'empuser'@'localhost';

FLUSH PRIVILEGES;