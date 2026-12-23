CREATE DATABASE Amazon;
CREATE TABLE Customer(
Customer_ID INT primary key,
Name varchar(50),
Birthdate DATE,
Phone_no INT,
Address varchar(100)
);
CREATE TABLE Product(
Product_ID INT primary key,
Product_Name varchar(50),
Product_price INT,
Manufacturing DATE 
);
INSERT INTO Product
VALUES('201','Steel_waterbottle',2201,21/06/26),
('202','Kurtis',2210,22/07/26),
('203','Smart_watch',2340,23/07/26);
