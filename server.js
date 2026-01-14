const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json());

// MongoDB Connection
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/launchweb_local_test";

let isMongoConnected = false;

mongoose.connect(MONGO_URI)
  .then(() => {
    console.log("✅ MongoDB Connected");
    isMongoConnected = true;
  })
  .catch(err => {
    console.log("⚠️ MongoDB Connection Failed (Using Local Backup Mode)");
    // console.error(err); // Optional: Start logging error if needed
  });

// Define Mongoose Schema & Model
const ContactSchema = new mongoose.Schema({
  name: String,
  businessName: String,
  email: String,
  phone: String,
  date: { type: Date, default: Date.now }
});

ContactSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: function (doc, ret) { delete ret._id; }
});

const Contact = mongoose.model("Contact", ContactSchema);

// Local JSON File Path (Backup)
const dataDir = path.join(__dirname, "data");
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);
const dataFile = path.join(dataDir, "contacts.json");

// Helper: Read JSON Data
const readLocalData = () => {
  if (!fs.existsSync(dataFile)) return [];
  try {
    return JSON.parse(fs.readFileSync(dataFile));
  } catch (e) {
    return [];
  }
};

// Helper: Write JSON Data
const writeLocalData = (data) => {
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
};

// test route
app.get("/", (req, res) => {
  res.send(`LaunchWeb Backend is Running. Mode: ${isMongoConnected ? "Online DB" : "Local Backup"}`);
});

// SAVE contact form data
app.post("/api/contact", async (req, res) => {
  const { name, businessName, email, phone } = req.body;

  if (!name || !email || !phone) {
    return res.status(400).json({ message: "Missing fields" });
  }

  try {
    if (isMongoConnected) {
      // MongoDB Mode
      const newContact = await Contact.create({ name, businessName, email, phone });
      return res.json({ message: "Message sent successfully ✅ (Saved to Cloud)", contact: newContact });
    } else {
      // Local Backup Mode
      const contacts = readLocalData();
      const newContact = {
        id: Date.now().toString(),
        name,
        businessName,
        email,
        phone,
        date: new Date().toISOString()
      };
      contacts.push(newContact);
      writeLocalData(contacts);
      return res.json({ message: "Message sent successfully ✅ (Saved Locally)", contact: newContact });
    }
  } catch (error) {
    console.error("Error saving contact:", error);
    res.status(500).json({ message: "Server Error" });
  }
});

// READ data for admin page
app.get("/api/contacts", async (req, res) => {
  try {
    if (isMongoConnected) {
      const contacts = await Contact.find().sort({ date: -1 });
      res.json(contacts);
    } else {
      const contacts = readLocalData();
      // Sort local data by date desc
      contacts.sort((a, b) => new Date(b.date) - new Date(a.date));
      res.json(contacts);
    }
  } catch (error) {
    console.error("Error fetching contacts:", error);
    res.status(500).json([]);
  }
});

// DELETE contact
app.delete("/api/contacts/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (isMongoConnected) {
      const deletedContact = await Contact.findByIdAndDelete(id);
      if (!deletedContact) return res.status(404).json({ success: false, message: "Contact not found" });
      return res.json({ success: true, message: "Contact deleted" });
    } else {
      let contacts = readLocalData();
      const initialLength = contacts.length;
      contacts = contacts.filter(c => c.id !== id);

      if (contacts.length === initialLength) return res.status(404).json({ success: false, message: "Contact not found" });

      writeLocalData(contacts);
      return res.json({ success: true, message: "Contact deleted" });
    }
  } catch (error) {
    console.error("Error deleting contact:", error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log("Server running on port " + PORT);
});
