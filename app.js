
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

// ==============================
// ЭЛЕМЕНТЫ
// ==============================

function el(id) {
  return document.getElementById(id);
}

function text(id, value) {
  el(id).textContent = value;
}

// ==============================
// СОЕДИНЕНИЕ
// ==============================

function setConnection(status, message) {
  const dot = el("statusDot");

  dot.className = "dot";

  if (status === "online") dot.classList.add("online");
  if (status === "offline") dot.classList.add("offline");

  text("connectionText", message);
}

function connectMQTT() {

  setConnection("connecting", "Подключение...");

  mqttClient = mqtt.connect(MQTT_URL, {
    clientId: clientId,
    clean: true,
    connectTimeout: 10000,
    reconnectPeriod: 3000,
    keepalive: 30
  });

  mqttClient.on("connect", function () {

    connected = true;

    setConnection("online", "MQTT онлайн");

    mqttClient.subscribe(PREFIX + "/state");

    console.log("MQTT подключен");

  });

  mqttClient.on("reconnect", function () {
    connected = false;
    setConnection("connecting", "Переподключение...");
  });

  mqttClient.on("offline", function () {
    connected = false;
    setConnection("offline", "Нет связи");
  });

  mqttClient.on("error", function (err) {
    console.error(err);
    connected = false;
    setConnection("offline", "Ошибка MQTT");
  });

  mqttClient.on("message", function (topic, message) {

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
        "Обновлено: " + new Date().toLocaleTimeString("ru-RU")
      );

    }

    catch (error) {
      console.error("Ошибка JSON:", error);
    }

  });

}

// ==============================
// КОМАНДЫ
// ==============================

function send(command, value) {

  if (!connected || !mqttClient) {
    alert("Нет подключения к ESP32");
    return;
  }

  mqttClient.publish(
    PREFIX + "/" + command,
    String(value),
    { qos: 0, retain: false }
  );

  console.log("Отправлено:", command, value);

}

function toggleArm() {
  send("cmd/arm", currentState.armed ? "0" : "1");
}

function toggleLock() {
  send("cmd/lock", currentState.lock ? "0" : "1");
}

function toggleCurtain() {
  send("cmd/curtain", currentState.curtain ? "0" : "1");
}

// ==============================
// ОБНОВЛЕНИЕ ИНТЕРФЕЙСА
// ==============================

function updateInterface() {

  const s = currentState;

  text("temperature", Number(s.temp).toFixed(1) + " °C");
  text("humidity", Number(s.hum).toFixed(1) + " %");

  text(
    "armStatus",
    s.armed ? "Охрана включена" : "Охрана отключена"
  );

  el("armBtn").textContent = s.armed ? "Отключить" : "Включить";
  el("armBtn").className = s.armed ? "btn" : "btn green";

  text("alarmStatus", s.alarm ? "ТРЕВОГА!" : "Нет тревоги");
  text("alarmIcon", s.alarm ? "🚨" : "🟢");

  el("alarmCard").classList.toggle("danger", !!s.alarm);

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

// ==============================
// ЗАПУСК
// ==============================

window.send = send;
window.toggleArm = toggleArm;
window.toggleLock = toggleLock;
window.toggleCurtain = toggleCurtain;

connectMQTT();
