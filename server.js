const express = require("express");
const cors = require("cors");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

// Подключаем SQLite
const db = new sqlite3.Database(path.join(__dirname, "inventory.db"));

console.log("✅ Подключено к SQLite!");

// ========== ОРГАНИЗАЦИИ ==========
app.get("/api/organizations", (req, res) => {
  db.all("SELECT idorg as id, name, type FROM organization", (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// ========== ЭТАЖИ ==========
app.get("/api/floors/:orgId", (req, res) => {
  db.all(
    "SELECT idfloor as id, number, name FROM floor WHERE organization_idorg = ?",
    [req.params.orgId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    },
  );
});

// ========== КАБИНЕТЫ ==========
app.get("/api/cabinets/:floorId", (req, res) => {
  db.all(
    "SELECT idcabinet as id, number, name FROM cabinet WHERE floor_idfloor = ?",
    [req.params.floorId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    },
  );
});

// ========== АРМ ==========

// Получить АРМ по кабинету
app.get("/api/workstations/:cabinetId", (req, res) => {
  db.all(
    "SELECT * FROM workstansion WHERE cabinet_idcabinet = ?",
    [req.params.cabinetId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    },
  );
});

// Добавить АРМ
app.post("/api/workstations", (req, res) => {
  const {
    cabinet_id,
    name,
    ip_address,
    os,
    has_password,
    password_compliance,
    rutoken,
    ram,
    network_type,
    auto_logout,
    storage_type,
  } = req.body;

  if (!cabinet_id || !name) {
    return res.status(400).json({ error: "cabinet_id и name обязательны" });
  }

  const data = {
    cabinet_idcabinet: cabinet_id,
    name: name,
    ip_address: ip_address || "",
    os: os || "",
    has_password: has_password ? 1 : 0,
    password_compliance: password_compliance ? 1 : 0,
    rutoken: rutoken !== undefined ? (rutoken ? 1 : 0) : 1,
    ram: ram || "",
    network_type: network_type || "",
    auto_logout: auto_logout !== undefined ? (auto_logout ? 1 : 0) : 1,
    storage_type: storage_type || "",
  };

  const keys = Object.keys(data);
  const values = Object.values(data);
  const placeholders = keys.map(() => "?").join(",");

  db.run(
    `INSERT INTO workstansion (${keys.join(",")}) VALUES (${placeholders})`,
    values,
    function (err) {
      if (err) {
        console.error("❌ Ошибка добавления АРМ:", err.message);
        return res.status(500).json({ error: err.message });
      }
      console.log("✅ АРМ добавлен, ID:", this.lastID);
      res.status(201).json({ message: "АРМ добавлен", id: this.lastID });
    },
  );
});

// Обновить АРМ
app.put("/api/workstations/:id", (req, res) => {
  const id = req.params.id;
  const fields = [
    "name",
    "ip_address",
    "os",
    "has_password",
    "password_compliance",
    "rutoken",
    "ram",
    "network_type",
    "auto_logout",
    "storage_type",
  ];

  const data = {};
  fields.forEach((f) => {
    if (req.body[f] !== undefined) data[f] = req.body[f];
  });

  if (Object.keys(data).length === 0)
    return res.json({ message: "Нечего обновлять" });

  const sets = Object.keys(data)
    .map((k) => `${k} = ?`)
    .join(", ");
  const values = Object.values(data);

  db.run(
    `UPDATE workstansion SET ${sets} WHERE idwork = ?`,
    [...values, id],
    function (err) {
      if (err) {
        console.error("SQL ошибка:", err);
        return res.status(500).json({ error: err.message });
      }
      if (this.changes === 0)
        return res.status(404).json({ error: "АРМ не найден" });
      res.json({ message: "АРМ обновлён" });
    },
  );
});

// Удалить АРМ
app.delete("/api/workstations/:id", (req, res) => {
  const id = req.params.id;

  db.run(
    "DELETE FROM software_has_workstansion WHERE workstansion_idwork = ?",
    [id],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });

      db.run("DELETE FROM workstansion WHERE idwork = ?", [id], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0)
          return res.status(404).json({ error: "АРМ не найден" });
        res.json({ message: "АРМ удалён" });
      });
    },
  );
});

// ========== ПО ==========

// Получить справочник ПО
app.get("/api/software", (req, res) => {
  db.all("SELECT idsoftware as id, name FROM software", (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Получить ПО конкретного АРМ
app.get("/api/workstations/:armId/software", (req, res) => {
  db.all(
    "SELECT s.idsoftware as software_id, s.name FROM software s JOIN software_has_workstansion sw ON s.idsoftware = sw.software_idsoftware WHERE sw.workstansion_idwork = ?",
    [req.params.armId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    },
  );
});

// Добавить ПО на АРМ
app.post("/api/workstations/:armId/software", (req, res) => {
  const { software_id } = req.body;
  if (!software_id)
    return res.status(400).json({ error: "software_id обязателен" });

  db.run(
    "INSERT OR IGNORE INTO software_has_workstansion (software_idsoftware, workstansion_idwork) VALUES (?, ?)",
    [software_id, req.params.armId],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.status(201).json({ message: "ПО добавлено" });
    },
  );
});

// Удалить ПО с АРМ
app.delete("/api/workstations/:armId/software/:softwareId", (req, res) => {
  db.run(
    "DELETE FROM software_has_workstansion WHERE software_idsoftware = ? AND workstansion_idwork = ?",
    [req.params.softwareId, req.params.armId],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ message: "ПО удалено" });
    },
  );
});

// ========== АВТОРИЗАЦИЯ ==========
app.post("/api/login", (req, res) => {
  const { login, pin } = req.body;
  if (!login || !pin)
    return res.status(400).json({ error: "Логин и пин-код обязательны" });

  db.get(
    "SELECT * FROM useraudit WHERE login = ? AND password = ?",
    [login, pin],
    (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row)
        return res.status(401).json({ error: "Неверный логин или пин-код" });
      res.json({
        message: "Успешный вход",
        user: { id: row.iduser, login: row.login },
      });
    },
  );
});

// ========== ЗАПУСК ==========
app.listen(PORT, () => console.log(`🚀 Сервер: http://localhost:${PORT}`));
