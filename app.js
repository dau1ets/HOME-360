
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

// ======================================
// HTML ELEMENTS
// ======================================

function el(id) {
  return document.getElementById(id);
}

function text(id, value) {
  const element = el(id);

  if (element) {
    element.textContent = value;
  }
}

// ======================================
// CONNECTION STATUS
// ======================================

function setConnection(status, message) {

  const dot = el("statusDot");

  if (dot) {
    dot.className = "dot";

    if (status === "online") {
      dot.classList.add("online");
    }

    if (status === "offline") {
      dot.classList.add("offline");
    }
  }

  text("connectionText", message);
  text("mqttStatus", message);
}

// ======================================
// MQTT CONNECTION
// ======================================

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

    setConnection(
      "connecting",
      "MQTT онлайн · ожидание ESP32"
    );

    mqttClient.subscribe(PREFIX + "/state", function(error) {

      if (error) {
        console.error("Ошибка подписки:", error);
      } else {
        console.log("HOME 360: подписка выполнена");
      }

    });

  });

  mqttClient.on("reconnect", function() {

    connected = false;

    setConnection("connecting", "Переподключение...");

  });

  mqttClient.on("offline", function() {

    connected = false;

    setConnection("offline", "Нет подключения");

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

  // Получение данных ESP32

  mqttClient.on("message", function(topic, message) {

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

      text(
        "lastUpdate",
        "Обновлено: " +
        new Date().toLocaleTimeString("ru-RU")
      );

      text("espStatus", "Подключена");

    }

    catch(error) {

      console.error("Ошибка JSON:", error);

    }

  });

}

// ======================================
// ESP32 CONNECTION MONITOR
// ======================================

setInterval(function() {

  if (!connected) {

    text("espStatus", "Нет подключения");
    return;

  }

  if (!hasState) {

    text("espStatus", "Ожидание данных");

    setConnection(
      "connecting",
      "Ожидание ESP32"
    );

    return;

  }

  const difference = Date.now() - lastStateTime;

  if (difference > 7000) {

    text("espStatus", "Нет связи");

    setConnection(
      "offline",
      "ESP32 не отвечает"
    );

  } else {

    text("espStatus", "Подключена");

    setConnection(
      "online",
      "HOME 360 онлайн"
    );

  }

}, 2000);

// ======================================
// SEND COMMANDS
// ======================================

function send(command, value) {

  if (!connected || !mqttClient) {

    alert("Нет подключения к MQTT!");

    return;

  }

  mqttClient.publish(
    PREFIX + "/" + command,
    String(value),
    {
      qos: 0,
      retain: false
    },
    function(error) {

      if (error) {
        console.error("Ошибка отправки:", error);
      }

    }
  );

  console.log("[HOME 360]", command, value);

}

// ======================================
// SECURITY
// ======================================

function toggleArm() {

  send(
    "cmd/arm",
    currentState.armed ? "0" : "1"
  );

}

// ======================================
// DOOR LOCK
// ======================================

function toggleLock() {

  send(
    "cmd/lock",
    currentState.lock ? "0" : "1"
  );

}

// ======================================
// CURTAINS
// ======================================

function toggleCurtain() {

  send(
    "cmd/curtain",
    currentState.curtain ? "0" : "1"
  );

}

// ======================================
// UPDATE INTERFACE
// ======================================

function updateInterface() {

  const s = currentState;

  // TEMPERATURE
  text(
    "temperature",
    Number(s.temp).toFixed(1) + " °C"
  );

  // HUMIDITY
  text(
    "humidity",
    Number(s.hum).toFixed(1) + " %"
  );

  // SECURITY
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

  text(
    "alarmIcon",
    s.alarm ? "🚨" : "🟢"
  );

  if (el("alarmCard")) {

    el("alarmCard").classList.toggle(
      "danger",
      !!s.alarm
    );

  }

  // LOCK
  text(
    "lockStatus",
    s.lock ? "Закрыт" : "Открыт"
  );

  text(
    "lockBtn",
    s.lock ? "Открыть" : "Закрыть"
  );

  // CURTAINS
  text(
    "curtainStatus",
    s.curtain ? "Открыты" : "Закрыты"
  );

  text(
    "curtainBtn",
    s.curtain ? "Закрыть" : "Открыть"
  );

  // LIGHT
  text(
    "lightStatus",

    s.lightAuto
      ? "Автоматический режим · " +
        (s.light ? "Включено" : "Выключено")

      : s.light
        ? "Включено вручную"
        : "Выключено вручную"
  );

  // FAN
  text(
    "fanStatus",

    s.fanAuto
      ? "Автоматический режим · " +
        (s.fan ? "Включён" : "Выключен")

      : s.fan
        ? "Включён вручную"
        : "Выключен вручную"
  );

  // SENSORS
  text(
    "motion",
    s.motion ? "Обнаружено" : "Нет движения"
  );

  text(
    "door",
    s.door ? "Открыта" : "Закрыта"
  );

  text(
    "fire",
    s.fire ? "ОБНАРУЖЕН ОГОНЬ!" : "Не обнаружен"
  );

  text("gas", s.gas);
  text("water", s.water);
  text("ldr", s.ldr);

}

// ======================================
// START APPLICATION
// ======================================

window.send = send;
window.toggleArm = toggleArm;
window.toggleLock = toggleLock;
window.toggleCurtain = toggleCurtain;

connectMQTT();
