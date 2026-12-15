const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync('firmware/SmartFan/src/WebPanel.cpp', 'utf8');
const script = source.match(/<script>([\s\S]*?)<\/script>/)[1];
const deviceName = 'HR Anku <trenażer> & "dom"';

class Element {
  children = [];
  handlers = {};
  style = {};
  classList = { toggle() {} };

  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  addEventListener(event, callback) { this.handlers[event] = callback; }
  focus() {}
}

function panel(responses) {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  const requests = [];
  const context = vm.createContext({
    document: { createElement: () => new Element(), getElementById: element },
    setInterval() {}, setTimeout() {},
    async fetch(url, options) {
      requests.push({ url, options });
      if (!responses.has(url)) throw new Error('Nieoczekiwane żądanie: ' + url);
      const data = responses.get(url);
      if (data instanceof Error) throw data;
      return { ok: true, json: async () => data };
    },
  });
  vm.runInContext(script.replace('setInterval(poll,1000);poll();', ''), context);
  return { context, element, requests };
}

test('skan Wi-Fi wyświetla nazwę jako tekst i zachowuje SSID przy wyborze', async () => {
  const responses = new Map([['/api/wifi_scan', [{ ssid: deviceName, rssi: -48 }]]]);
  const { context, element } = panel(responses);
  await vm.runInContext('scanWifi()', context);
  const [row] = element('wifiList').children;
  const [info, button] = row.children;
  assert.equal(info.children[0].children[1].textContent, deviceName);
  button.handlers.click();
  assert.equal(element('selSsid').innerText, deviceName);
  assert.equal(element('wifiForm').style.display, 'block');
  responses.set('/api/wifi_scan', new Error('offline'));
  await vm.runInContext('scanWifi()', context);
  assert.match(element('wifiList').innerHTML, /Błąd skanowania/);
});

test('lista BLE wyświetla nazwę jako tekst i wybiera właściwy indeks', async () => {
  const responses = new Map([
    ['/api/state', { mode: 3, cands: [
      { name: 'Pas 1', mac: '01', hr: false },
      { name: deviceName, mac: '02', hr: true },
    ] }],
    ['/api/pair', {}],
  ]);
  const { context, element, requests } = panel(responses);
  await vm.runInContext('poll()', context);
  const [info, button] = element('candList').children[1].children;
  assert.equal(info.children[0].children[1].textContent, deviceName);
  button.handlers.click();
  assert.equal(requests[1].url, '/api/pair');
  assert.equal(requests[1].options.body, 'index=1');
});

test('panel wyświetla wersję zgłoszoną przez firmware', async () => {
  assert.match(source, /<span class="ver" id="verTxt"><\/span>/);
  const { context, element } = panel(new Map([['/api/state', { ver: 'v2.4' }]]));
  await vm.runInContext('poll()', context);
  assert.equal(element('verTxt').innerText, 'v2.4');
});
