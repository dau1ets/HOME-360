
const PREFIX = "home360_xk29";
const MQTT_URL = "wss://broker.hivemq.com:8884/mqtt";

const tg = window.Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor("#101827");
  tg.setBackgroundColor("#101827");
}

const clientId =
  "home360_web_" + Math.random().toString(16).slice(2, 12);

let mqttClient;
let connected = false;
let hasState = false;
let lastStateTime = 0;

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

function el(id) {
  return document.getElementById(id);
}

function text(id, value) {
  if (el(id)) el(id).textContent = value;
}

function setConnection(status, message) {

  if (el("statusDot")) {
    el("statusDot").className =
      "dot" + (status === "online" ? " online" :
      status === "offline" ? " offline" : "");
  }

  text("connectionText", message);
  text("mqttStatus", message);
}

function connectMQTT() {

  mqttClient = mqtt.connect(MQTT_URL, {
    clientId,
    clean: true,
    connectTimeout: 15000,
    reconnectPeriod: 3000,
    keepalive: 30
  });

  setConnection("connecting", "Подключение...");

  mqttClient.on("connect", () => {

    connected = true;

    setConnection("connecting", "Ожидание ESP32");

    mqttClient.subscribe(PREFIX + "/state", error => {
      if (error) console.error(error);
    });

  });

  mqttClient.on("reconnect", () => {
    connected = false;
    setConnection("connecting", "Переподключение...");
  });

  mqttClient.on("offline", () => {
    connected = false;
    setConnection("offline", "Нет подключения");
  });

  mqttClient.on("close", () => {
    connected = false;
    setConnection("offline", "Соединение закрыто");
  });

  mqttClient.on("error", error => {
    console.error("MQTT:", error);
    connected = false;
    setConnection("offline", "Ошибка MQTT");
  });

  mqttClient.on("message", (topic, message) => {

    if (topic !== PREFIX + "/state") return;

    try {

      const data = JSON.parse(message.toString());

      currentState = {
        ...currentState,
        ...data
      };

      hasState = true;
      lastStateTime = Date.now();

      updateInterface();

      setConnection("online", "HOME 360 онлайн");

      text("espStatus", "Подключена");

      text(
        "lastUpdate",
        "Обновлено: " +
        new Date().toLocaleTimeString("ru-RU")
      );

    } catch (error) {
      console.error("JSON error:", error);
    }

  });

}

// =====================================
// SEND COMMAND
// =====================================

function send(command, value) {

  if (!connected || !mqttClient) {
    alert("Нет подключения к MQTT");
    return;
  }

  mqttClient.publish(
    PREFIX + "/" + command,
    String(value),
    { qos: 0, retain: false }
  );

}

// =====================================
// SECURITY
// =====================================

function toggleArm() {

  const nextState = !currentState.armed;

  send("cmd/arm", nextState ? "1" : "0");

}

// =====================================
// LOCK
// =====================================

function toggleLock() {

  send(
    "cmd/lock",
    currentState.lock ? "0" : "1"
  );

}

// =====================================
// CURTAINS
// =====================================

function toggleCurtain() {

  send(
    "cmd/curtain",
    currentState.curtain ? "0" : "1"
  );

}

// =====================================
// UPDATE INTERFACE
// =====================================

function updateInterface() {

  const s = currentState;

  text("temperature", Number(s.temp).toFixed(1) + " °C");
  text("humidity", Number(s.hum).toFixed(1) + " %");

  // SECURITY: true = enabled

  text(
    "armStatus",
    s.armed ? "Охрана включена" : "Охрана отключена"
  );

  text(
    "armBtn",
    s.armed ? "Отключить" : "Включить"
  );

  if (el("armBtn")) {
    el("armBtn").className =
      s.armed ? "btn" : "btn green";
  }

  // ALARM

  text(
    "alarmStatus",
    s.alarm ? "ТРЕВОГА!" : "Нет тревоги"
  );

  text("alarmIcon", s.alarm ? "🚨" : "🟢");

  if (el("alarmCard")) {
    el("alarmCard").classList.toggle("danger", !!s.alarm);
  }

  // LOCK

  text("lockStatus", s.lock ? "Закрыт" : "Открыт");
  text("lockBtn", s.lock ? "Открыть" : "Закрыть");

  // CURTAINS

  text("curtainStatus", s.curtain ? "Открыты" : "Закрыты");
  text("curtainBtn", s.curtain ? "Закрыть" : "Открыть");

  // LIGHT

  text(
    "lightStatus",
    s.lightAuto
      ? "Автоматический режим · " + (s.light ? "Включено" : "Выключено")
      : s.light ? "Включено вручную" : "Выключено вручную"
  );

  // FAN

  text(
    "fanStatus",
    s.fanAuto
      ? "Автоматический режим · " + (s.fan ? "Включён" : "Выключен")
      : s.fan ? "Включён вручную" : "Выключен вручную"
  );

  // SENSORS

  text("motion", s.motion ? "Обнаружено" : "Нет движения");
  text("door", s.door ? "Открыта" : "Закрыта");
  text("fire", s.fire ? "ОБНАРУЖЕН ОГОНЬ!" : "Не обнаружен");

  text("gas", s.gas);
  text("water", s.water);
  text("ldr", s.ldr);

}

// =====================================
// CONNECTION MONITOR
// =====================================

setInterval(() => {

  if (!connected) {
    text("espStatus", "Нет подключения");
    return;
  }

  if (!hasState) {
    text("espStatus", "Ожидание данных");
    setConnection("connecting", "Ожидание ESP32");
    return;
  }

  if (Date.now() - lastStateTime > 7000) {

    text("espStatus", "Нет связи");

    setConnection("offline", "ESP32 не отвечает");

  }

}, 2000);

// =====================================
// START
// =====================================

window.send = send;
window.toggleArm = toggleArm;
window.toggleLock = toggleLock;
window.toggleCurtain = toggleCurtain;

connectMQTT();
