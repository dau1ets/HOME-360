
const PREFIX = "home360_xk29";

const MQTT_URL = "wss://broker.hivemq.com:8884/mqtt";

const tg = window.Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor("#101827");
  tg.setBackgroundColor("#101827");
}

// ==============================
// ПОДКЛЮЧЕНИЕ MQTT
// ==============================

const clientId =
  "home360_web_" + Math.random().toString(16).slice(2, 12);

let mqttClient = null;

let connected = false;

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
  lock: true,
  curtain: false
};

let lightMode = "auto";
let fanMode = "auto";

// ==============================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ==============================

function element(id) {
  return document.getElementById(id);
}

function setText(id, value) {
  const el = element(id);
  if (el) el.textContent = value;
}

function setConnection(status, message) {
  const dot = element("statusDot");

  dot.className = "dot";

  if (status === "online") {
    dot.classList.add("online");
  }

  if (status === "offline") {
    dot.classList.add("offline");
  }

  setText("connectionText", message);
}

// ==============================
// ПОДКЛЮЧЕНИЕ
// ==============================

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

    setConnection("online", "Онлайн");

    console.log("MQTT подключен");

    mqttClient.subscribe(
      PREFIX + "/state",
      function (err) {
        if (err) {
          console.error("Ошибка подписки:", err);
        }
      }
    );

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
    console.error("MQTT ошибка:", err);
    connected = false;
    setConnection("offline", "Ошибка связи");
  });

  // Получение данных от ESP32

  mqttClient.on("message", function (topic, message) {

    if (topic !== PREFIX + "/state") return;

    try {

      const data = JSON.parse(message.toString());

      currentState = {
        ...currentState,
        ...data
      };

      updateInterface();

      setText(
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
// ОТПРАВКА КОМАНД
// ==============================

function send(command, value) {

  if (!connected || !mqttClient) {
    alert("Нет подключения к HOME 360");
    return;
  }

  const topic = PREFIX + "/" + command;

  mqttClient.publish(topic, String(value));

  console.log("Команда:", topic, value);

  if (command === "cmd/light") {
    lightMode = value === "auto" ? "auto" : "manual";
  }

  if (command === "cmd/fan") {
    fanMode = value === "auto" ? "auto" : "manual";
  }

  updateInterface();
}

// ==============================
// УПРАВЛЕНИЕ ОХРАНОЙ
// ==============================

function toggleArm() {

  const value = currentState.armed ? "0" : "1";

  send("cmd/arm", value);

}

// ==============================
// УПРАВЛЕНИЕ ЗАМКОМ
// ==============================

function toggleLock() {

  const value = currentState.lock ? "0" : "1";

  send("cmd/lock", value);

}

// ==============================
// УПРАВЛЕНИЕ ШТОРАМИ
// ==============================

function toggleCurtain() {

  const value = currentState.curtain ? "0" : "1";

  send("cmd/curtain", value);

}

// ==============================
// ОБНОВЛЕНИЕ ИНТЕРФЕЙСА
// ==============================

function updateInterface() {

  const s = currentState;

  // Температура и влажность

  setText("temperature", Number(s.temp).toFixed(1) + " °C");

  setText("humidity", Number(s.hum).toFixed(1) + " %");

  // Охрана

  setText(
    "armStatus",
    s.armed ? "Охрана включена" : "Охрана отключена"
  );

  const armBtn = element("armBtn");

  armBtn.textContent = s.armed ? "Отключить" : "Включить";

  armBtn.className = s.armed ? "btn" : "btn green";

  // Тревога

  setText(
    "alarmStatus",
    s.alarm ? "ТРЕВОГА!" : "Нет тревоги"
  );

  setText("alarmIcon", s.alarm ? "🚨" : "🟢");

  element("alarmStatus").parentElement.parentElement
    .classList.toggle("danger", !!s.alarm);

  // Замок

  setText(
    "lockStatus",
    s.lock ? "Закрыт" : "Открыт"
  );

  setText(
    "lockBtn",
    s.lock ? "Открыть" : "Закрыть"
  );

  // Шторы

  setText(
    "curtainStatus",
    s.curtain ? "Открыты" : "Закрыты"
  );

  setText(
    "curtainBtn",
    s.curtain ? "Закрыть" : "Открыть"
  );

  // Свет

  setText(
    "lightStatus",
    lightMode === "auto"
      ? "Автоматический режим"
      : s.light ? "Включён вручную" : "Выключен вручную"
  );

  // Вентилятор

  setText(
    "fanStatus",
    fanMode === "auto"
      ? "Автоматический режим"
      : s.fan ? "Включён вручную" : "Выключен вручную"
  );

  // Датчики

  setText("motion", s.motion ? "Обнаружено" : "Нет движения");

  setText("door", s.door ? "Открыта" : "Закрыта");

  setText("fire", s.fire ? "ОБНАРУЖЕН ОГОНЬ!" : "Не обнаружен");

  setText("gas", s.gas);

  setText("water", s.water);

  setText("ldr", s.ldr);

}

// ==============================
// ЗАПУСК
// ==============================

connectMQTT();

// Делаем функции доступными HTML-кнопкам

window.send = send;
window.toggleArm = toggleArm;
window.toggleLock = toggleLock;
window.toggleCurtain = toggleCurtain;
