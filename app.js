
const PREFIX = "home360_xk29";
const MQTT_URL = "wss://broker.hivemq.com:8884/mqtt";

const tg = window.Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor("#101827");
  tg.setBackgroundColor("#101827");
}

// =====================================
// NFC HOME 360
// =====================================

// Telegram передает параметр startapp через start_param
let nfcPending =
  tg?.initDataUnsafe?.start_param === "nfc";

let nfcExecuted = false;

// =====================================
// MQTT
// =====================================

const clientId =
  "home360_web_" + Math.random().toString(16).slice(2, 12);

let mqttClient = null;
let connected = false;
let hasState = false;

let lightMode = "auto";
let fanMode = "auto";

let currentState = {
  armed: false,
  alarm: false,
  motion: false,
  door: false,
  temp: 0,
  hum: 0,
  gas: 0,
  fire: false,
  water: 0,
  ldr: 0,
  light: false,
  fan: false,
  lightAuto: true,
  fanAuto: true,
  lock: true,
  curtain: false
};

// =====================================
// HTML ELEMENTS
// =====================================

function el(id) {
  return document.getElementById(id);
}

function text(id, value) {
  const element = el(id);
  if (element) element.textContent = value;
}

// =====================================
// CONNECTION STATUS
// =====================================

function setConnection(status, message) {
  const dot = el("statusDot");

  if (dot) {
    dot.className = "dot";

    if (status === "online") dot.classList.add("online");
    if (status === "offline") dot.classList.add("offline");
  }

  text("connectionText", message);
}

// =====================================
// SEND MQTT COMMAND
// =====================================

function send(command, value) {
  if (!connected || !mqttClient) {
    console.error("MQTT не подключен");
    text("lastUpdate", "Нет подключения к MQTT");
    return false;
  }

  mqttClient.publish(
    PREFIX + "/" + command,
    String(value),
    { qos: 0, retain: false },
    function(error) {
      if (error) {
        console.error("Ошибка отправки:", error);
      }
    }
  );

  console.log("MQTT:", command, value);
  return true;
}

// =====================================
// NFC ARM TOGGLE
// =====================================

function executeNFC() {

  if (!nfcPending || nfcExecuted || !hasState || !connected) {
    return;
  }

  // Защита от повторного выполнения в этом запуске
  nfcExecuted = true;
  nfcPending = false;

  // Получаем реальное состояние ESP32
  const nextState = currentState.armed ? "0" : "1";

  const success = send("cmd/arm", nextState);

  if (!success) {
    nfcPending = true;
    nfcExecuted = false;
    return;
  }

  console.log(
    "HOME 360 NFC:",
    nextState === "1"
      ? "ОХРАНА ВКЛЮЧЕНА"
      : "ОХРАНА ОТКЛЮЧЕНА"
  );

  text(
    "lastUpdate",
    nextState === "1"
      ? "NFC: отправлена команда ВКЛЮЧИТЬ охрану"
      : "NFC: отправлена команда ОТКЛЮЧИТЬ охрану"
  );
}

// =====================================
// CONNECT MQTT
// =====================================

function connectMQTT() {

  setConnection("connecting", "Подключение...");

  mqttClient = mqtt.connect(MQTT_URL, {
    clientId: clientId,
    clean: true,
    connectTimeout: 15000,
    reconnectPeriod: 3000,
    keepalive: 30
  });

  mqttClient.on("connect", function() {

    connected = true;

    setConnection("online", "MQTT онлайн");

    mqttClient.subscribe(PREFIX + "/state", function(error) {
      if (error) {
        console.error("Ошибка подписки:", error);
      } else {
        console.log("Подписка на состояние ESP32");
      }
    });

    console.log("MQTT подключен");

  });

  mqttClient.on("reconnect", function() {
    connected = false;
    setConnection("connecting", "Переподключение...");
  });

  mqttClient.on("offline", function() {
    connected = false;
    setConnection("offline", "Нет связи");
  });

  mqttClient.on("close", function() {
    connected = false;
    setConnection("offline", "Соединение закрыто");
  });

  mqttClient.on("error", function(error) {
    console.error("MQTT ERROR:", error);
    connected = false;
    setConnection("offline", "Ошибка MQTT");
  });

  // ===================================
  // RECEIVE ESP32 STATE
  // ===================================

  mqttClient.on("message", function(topic, message) {

    if (topic !== PREFIX + "/state") return;

    try {

      const data = JSON.parse(message.toString());

      currentState = {
        ...currentState,
        ...data
      };

      lightMode = currentState.lightAuto ? "auto" : "manual";
      fanMode = currentState.fanAuto ? "auto" : "manual";

      hasState = true;

      updateInterface();

      text(
        "lastUpdate",
        "Обновлено: " +
        new Date().toLocaleTimeString("ru-RU")
      );

      // NFC выполняется только после получения
      // актуального состояния от ESP32
      executeNFC();

    } catch(error) {
      console.error("Ошибка JSON:", error);
    }

  });

}

// =====================================
// ARM BUTTON
// =====================================

function toggleArm() {
  send("cmd/arm", currentState.armed ? "0" : "1");
}

// =====================================
// LOCK BUTTON
// =====================================

function toggleLock() {
  send("cmd/lock", currentState.lock ? "0" : "1");
}

// =====================================
// CURTAIN BUTTON
// =====================================

function toggleCurtain() {
  send("cmd/curtain", currentState.curtain ? "0" : "1");
}

// =====================================
// UPDATE INTERFACE
// =====================================

function updateInterface() {

  const s = currentState;

  text("temperature", Number(s.temp).toFixed(1) + " °C");
  text("humidity", Number(s.hum).toFixed(1) + " %");

  text(
    "armStatus",
    s.armed ? "Охрана включена" : "Охрана отключена"
  );

  const armBtn = el("armBtn");

  if (armBtn) {
    armBtn.textContent = s.armed ? "Отключить" : "Включить";
    armBtn.className = s.armed ? "btn" : "btn green";
  }

  text("alarmStatus", s.alarm ? "ТРЕВОГА!" : "Нет тревоги");
  text("alarmIcon", s.alarm ? "🚨" : "🟢");

  const alarmCard = el("alarmCard");

  if (alarmCard) {
    alarmCard.classList.toggle("danger", !!s.alarm);
  }

  text("lockStatus", s.lock ? "Закрыт" : "Открыт");
  text("lockBtn", s.lock ? "Открыть" : "Закрыть");

  text("curtainStatus", s.curtain ? "Открыты" : "Закрыты");
  text("curtainBtn", s.curtain ? "Закрыть" : "Открыть");

  text(
    "lightStatus",
    lightMode === "auto"
      ? "Автоматический режим · " + (s.light ? "Включено" : "Выключено")
      : s.light ? "Включён вручную" : "Выключен вручную"
  );

  text(
    "fanStatus",
    fanMode === "auto"
      ? "Автоматический режим · " + (s.fan ? "Включён" : "Выключен")
      : s.fan ? "Включён вручную" : "Выключен вручную"
  );

  text("motion", s.motion ? "Обнаружено" : "Нет движения");
  text("door", s.door ? "Открыта" : "Закрыта");
  text("fire", s.fire ? "ОБНАРУЖЕН ОГОНЬ!" : "Не обнаружен");
  text("gas", s.gas);
  text("water", s.water);
  text("ldr", s.ldr);

}

// =====================================
// GLOBAL FUNCTIONS FOR HTML BUTTONS
// =====================================

window.send = send;
window.toggleArm = toggleArm;
window.toggleLock = toggleLock;
window.toggleCurtain = toggleCurtain;

// =====================================
// START HOME 360
// =====================================

connectMQTT();

console.log("HOME 360 STARTED");
console.log("NFC START PARAM:", tg?.initDataUnsafe?.start_param);
