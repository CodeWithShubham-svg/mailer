const express = require("express");
const nodemailer = require("nodemailer");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const rateLimit = require("express-rate-limit");
require("dotenv").config();

const app = express();

// ✅ IMPORTANT (for real IP)
app.set("trust proxy", true);

app.use(cors());
app.use(express.json());

// 📂 FILE PATHS
const logPath = path.join(__dirname, "logs.txt");

// 🚫 RATE LIMIT
app.use("/message", rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  message: { success: false, msg: "Too many requests" }
}));

// ⏳ COOLDOWN
const lastSent = {};

// 📧 TRANSPORTER
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// 🔥 VERIFY MAIL SERVER ON START
transporter.verify((err, success) => {
  if (err) {
    console.log("❌ Mail config error:", err.message);
  } else {
    console.log("✅ Mail server ready");
  }
});

// 🔥 CLEAN IP FUNCTION
function getClientIP(req) {
  let ip =
    req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
    req.socket?.remoteAddress ||
    req.ip;

  if (!ip) return "Unknown";

  if (ip === "::1") ip = "127.0.0.1";

  if (ip.startsWith("::ffff:")) {
    ip = ip.replace("::ffff:", "");
  }

  return ip;
}

// ✅ TEST ROUTE
app.get("/", (req, res) => {
  res.send("Server working ✅");
});

// 🚀 MAIN ROUTE
app.post("/message", async (req, res) => {
  console.log("\n📥 New Request");

  const { name, email, message, company } = req.body;

  const ip = getClientIP(req);
  console.log("🌐 IP:", ip);
  console.log("📦 Data:", req.body);

  // 🛡️ HONEYPOT
  if (company) {
    console.log("🚫 Bot blocked");
    return res.json({ success: false });
  }

  // ❌ VALIDATION
  if (!name || !email || !message) {
    return res.json({ success: false, msg: "All fields required" });
  }

  try {
    const time = new Date().toLocaleString();

    // ======================
    // 🧾 SAVE LOG
    // ======================
    try {
      fs.appendFileSync(logPath, `
${time}
IP: ${ip}
Name: ${name}
Email: ${email}
Message: ${message}
-------------------------
`);
      console.log("📂 Log saved:", logPath);
    } catch (e) {
      console.log("❌ Log error:", e.message);
    }

    // ======================
    // 📩 ADMIN EMAIL
    // ======================
    const adminMail = await transporter.sendMail({
      from: `"Hypersect" <${process.env.EMAIL_USER}>`,
      to: process.env.EMAIL_USER,

      subject: `New message from ${name}`,

      text: `
Time: ${time}
IP: ${ip}

Name: ${name}
Email: ${email}

Message:
${message}
`,

      replyTo: email
    });

    console.log("📩 Admin mail:", adminMail.response);

    // ⏳ delay
    await new Promise(r => setTimeout(r, 1000));

    // ======================
    // 📩 USER AUTO REPLY
    // ======================
    if (email !== process.env.EMAIL_USER) {
      const userMail = await transporter.sendMail({
        from: `"Hypersect" <${process.env.EMAIL_USER}>`,
        to: email,

        subject: "We received your message",

        html: `
          <div style="font-family:Arial, sans-serif; padding:20px">
            <h2 style="color:#2563eb;">Hi ${name},</h2>
            <p>Thank you for contacting us.</p>
            <p>We will get back to you shortly.</p>
            <hr/>
            <small>Hypersoft Innovation</small>
          </div>
        `
      });

      console.log("📩 User mail:", userMail.response);
    }

    res.json({ success: true });

  } catch (err) {
    console.log("❌ ERROR:", err.message);
    res.json({ success: false, msg: "Server error" });
  }
});

// ▶️ START SERVER
app.listen(5000, () => {
  console.log("🚀 Server running on http://localhost:5000");
});