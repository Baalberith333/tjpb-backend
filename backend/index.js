const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const { MongoClient, ObjectId } = require("mongodb");
const ejs = require("ejs");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const strict = require("assert/strict");

dotenv.config();

const app = express();
const PORT = process.env.PORT;
const client = new MongoClient(process.env.MONGODB_URI,{
    autoSelectFamily:false
})

app.use(cors());
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({extended : true}));
app.use(express.static(path.join(__dirname,"..","frontend")));

app.set("view engine", "ejs");
app.set("views", "./views");

async function connectToMongoDB(){
    try {
        await client.connect();
        console.log("Connect to mongodb successfully!");
        return client;
        
    } catch (error) {

        console.dir(error)
        
    }
}

function tokenVerification(req,res,next) {

    let token = req.cookies.token;


    if (!token && req.headers.authorization) {

        token = req.headers.authorization.split(" ")[1];
        
    }

    if (!token && req.query.token) {

        token = req.query.token;
        
    }

    if (!token) {

        return res.redirect("/login")
        
    }

   

    try {

        const decoder = jwt.verify(token, process.env.JWT_SECRET);

        req.user = decoder;

        next();
        
    } catch (error) {
        return res.redirect("/login");
    }
    
}

const db = client.db("tjpb_data");

app.post("/api/cases", tokenVerification, async (req,res) => {

    try {
        
        const newCase = req.body;
    
        await db.collection("cases").insertOne(newCase);

        res.status(201).json(
            {
                message : "Case created successfully!",
                case: newCase
            }
        );

    } catch (error) {

        console.error("Internal server error: ", error)

        res.status(500).json({message: "Error adding case!"})  
    }

})

app.post("/api/register", async(req,res) => {

    const {name,email,password,job_title, oab} = req.body;

    if (!name || !email || !password || !job_title) {

        console.log("Input Error: obligatory fields must be filled up!")
       return res.status(400).json({message: "Campos obrigatórios não respondidos corretamente!"});
        
    }

    const salt = await bcrypt.genSalt(10);
    const hashPassword = await bcrypt.hash(password, salt);

    const newUser = {
        name,
        email,
        password : hashPassword,
        job_title,
        oab: oab? oab : ""
    }

    try {
        
        await db.collection("users").insertOne(newUser);
     
        res.status(201).json({
         message: "User Created successfully!",
         user: newUser
        })

    } catch (error) {

        console.error("Error creating user: ", error);

        res.status(500).json({message: "Server error: try later!"})
        
    }

})

app.post("/api/login", async (req, res) =>{

    const {email,password} = req.body;

    if (!email || !password) {

        return res.status(400).json({message: "All fields must be filled up!"})
        
    }

    try {
        
        
        const user = await db.collection("users").findOne({email : email})
        
        if (!user) {
            
            console.log("User not found!")
            return res.status(404).json({
                message: "User not Found!",
                success: "false"
            })
            
        }
        
        const userPassword = await bcrypt.compare(password, user.password);
        
        
        if (!userPassword) {
            return res.status(401).json({ message: "Incorrect password!" });
}
    
const token = jwt.sign(
    {
        userId : user._id,
        job_title: user.job_title

    },
    
    process.env.JWT_SECRET,
    {expiresIn: "2h"}
)

res.cookie("token",token,{
    httpOnly:true,
    secure:false,
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 2
})

res.status(200).json({
    message: "User logged SuccessFully!",
    token: token,
    user: {
        id: user._id,
        name: user.name,
        job_title: user.job_title
    }
})


} catch (error) {
    console.error("Error autenticating user!")
    res.status(500).json({message : "Server Error: try later!"})
}

})

app.put("/api/updateCase/:id", tokenVerification,async (req, res) => {

    try {
        
        const id = req.params.id;
        const updateId = new ObjectId(id);
        
        const {number, type, date, subject, deadLine, status, responsible} = req.body;
        
        if (!number || !type || !date || !subject || !deadLine || !status || !responsible) {
            
        console.log("At least one field must be filled up! ")
        
    }

    const updatedCase = {
        number, 
        type,
        date, 
        subject, 
        deadLine, 
        status, 
        responsible
    }
    
    const updated = await db.collection("cases").updateOne(
        {_id: updateId},
        {$set: updatedCase}
);
    
    if (updated.matchedCount === 0) {
        
        return res.status(404).send({
            message: "Case not found!",
            updated: updated.matchedCount
        }) 
    }
    
    res.status(201).json({
        message: "Updated successfully!",
        updated: updated
    })

} catch (error) {
    console.log("Error: Server error!", error)
    res.status(500).json({
        message: "Server Error: Try later!"
    })
}

})

app.get("/", tokenVerification,async (req,res) => {

    try {
        
        const response = await db.collection("cases").find().toArray();
    
        res.render("index", {caseList: response});

    } catch (error) {
        
        console.error("Error fetching caseList!",error)
        res.status(500).json({
            message: "Server error: Try later!"
        })
    }

})

app.get("/login",(req,res) =>{

    res.render("login");
})

app.get("/api/getCases", tokenVerification,async (req,res) => {

    try {
        
        const cases = await db.collection("cases").find().toArray();
    
        res.status(200).json(
            {
                message: "Cases fetched successfully!",
                response: cases
    
            }
        )

        return cases;

    } catch (error) {
        
        console.log("Error fetching cases", error);
        res.status(500).json({message: "Internal server error!"})
    }


})

app.get("/api/userList", async(req,res) => {

    try {

      const users = await db.collection("users").find().toArray();

      if (users.length === 0) {

       return res.status(200).json({
            message: "No users registered yet: Try later",
            response: "[]"
        })
        
      }

      res.status(201).json({
        messsage: "Users found sucessfully!",
        response: users
      })
        
    } catch (error) {
        console.error("Server Error: try later!", error)
        res.status(500).json({
            message: "Server Error: try later",
            details: error

        })
    }

})

app.get("/logout", (req,res) => {

    res.clearCookie("token");

    res.redirect = "/login"
})

app.delete("/api/deleteCase/:id", tokenVerification ,async (req,res) => {

    try {
        
        const id = req.params.id;
        const caseId = new ObjectId(id);
        
        const deleteCase = await db.collection("cases").deleteOne({_id: caseId});
        
    if (deleteCase.deletedCount === 0) {
        console.log("Not Found!")
        return res.status(404).json({message: "Error: case not found!"})
    
    }
    
    res.status(200).json({
        
        message: "Case deleted successfully!",
        deleted: deleteCase.deletedCount
    })

} catch (error) {
    
    console.error("Error: Server Error!", error)
    res.status(500).json({message: "Server internal error!"})
}

})

connectToMongoDB().then(() => {
    app.listen(PORT, () => {
        console.log("Running at port: " + PORT)
    })

})
