import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BASE, FLASH_SIZE, parseMemory, inspectBinary, Stm32Dfu } from '../public/stm32-dfu.js';

const geometry = '@Internal Flash /0x08000000/04*016Kg,01*064Kg,03*128Kg';
const sectors = parseMemory(geometry);
assert.equal(sectors.reduce((sum, s) => sum + s.size, 0), FLASH_SIZE);
for (const bad of [geometry.replace('03*128', '07*128'), geometry.replace('Kg', 'Ka'), '@Option Bytes /0x1FFFC000/01*016 e', geometry.replace('08000000', '20000000')]) {
  assert.throws(() => parseMemory(bad));
}
const firmware = new Uint8Array(await readFile(new URL('../../firm stm32f407/MM_control.bin', import.meta.url)));
assert.equal(inspectBinary(firmware).reset, 0x0800e2c9);
for (const bad of [new Uint8Array(7), new Uint8Array(FLASH_SIZE + 4), new Uint8Array(32)]) assert.throws(() => inspectBinary(bad));
const invalid = firmware.slice(); new DataView(invalid.buffer).setUint32(4, 0x0800e2c8, true);
assert.throws(() => inspectBinary(invalid));

// Stateful USB model: enforces the AN3156 DNLOAD/GETSTATUS/ABORT/UPLOAD sequence.
class UsbModel {
  constructor() {
    this.memory = new Uint8Array(FLASH_SIZE).fill(0x5a); this.state = 2;
    this.pointer = BASE; this.erased = []; this.code = 0; this.pending = undefined;
    this.vendorId = 0x0483; this.productId = 0xdf11; this.opened = false;
    this.configurations = [{ configurationValue: 1 }]; this.configuration = undefined;
    this.events = []; this.corrupt = false;
  }
  async open() { this.opened = true; }
  async close() { this.opened = false; }
  async selectConfiguration(value) { this.configuration = { configurationValue: value }; }
  async claimInterface(value) { assert.equal(value, 0); }
  async selectAlternateInterface(value, alternate) { assert.equal(value, 0); assert.equal(alternate, 0); }
  async controlTransferOut(setup, data) {
    assert.equal(setup.requestType, 'class'); assert.equal(setup.index, 0);
    this.events.push([setup.request, setup.value, data.length]);
    if (setup.request === 6) { assert.ok([2, 5, 9].includes(this.state)); this.state = 2; }
    else if (setup.request === 4) { assert.equal(this.state, 10); this.state = 2; this.code = 0; }
    else if (setup.request === 1) {
      assert.ok([2, 5].includes(this.state));
      this.pending = () => {
        if (setup.value === 0) {
          assert.equal(data.length, 5); const address = new DataView(data.buffer, data.byteOffset, 5).getUint32(1, true);
          if (data[0] === 0x21) this.pointer = address;
          else if (data[0] === 0x41) {
            const sector = sectors.find(s => s.address === address); assert.ok(sector);
            this.erased.push(address); this.memory.fill(0xff, address - BASE, address - BASE + sector.size);
          } else assert.fail('Unexpected destructive command');
        } else {
          assert.equal(setup.value, 2); this.memory.set(data, this.pointer - BASE);
        }
      };
      this.state = 3;
    } else assert.fail(`Unexpected OUT request ${setup.request}`);
    return { status: 'ok', bytesWritten: data.length };
  }
  async controlTransferIn(setup, length) {
    let bytes;
    if (setup.requestType === 'standard') {
      const type = setup.value >> 8, index = setup.value & 255;
      if (type === 2) {
        // Config + internal Flash interface + functional descriptor, transfer size 2048.
        bytes = Uint8Array.from([9, 2, 27, 0, 1, 1, 0, 0x80, 50, 9, 4, 0, 0, 0, 0xfe, 1, 2, 4, 9, 0x21, 0x0b, 0xff, 0, 0, 8, 0x1a, 1]);
      } else if (type === 3 && index === 0) bytes = Uint8Array.from([4, 3, 9, 4]);
      else { const text = Buffer.from(geometry, 'utf16le'); bytes = Uint8Array.from([text.length + 2, 3, ...text]); }
      bytes = bytes.slice(0, length);
    } else if (setup.request === 3) {
      if (this.state === 3) this.state = 4;
      else if (this.state === 4) { this.pending(); this.pending = undefined; this.state = 5; }
      bytes = Uint8Array.from([this.code, 0, 0, 0, this.state, 0]);
    } else if (setup.request === 2) {
      assert.equal(this.state, 2); assert.equal(setup.value, 2); this.state = 9;
      bytes = this.memory.slice(this.pointer - BASE, this.pointer - BASE + length);
      if (this.corrupt) bytes[0] ^= 1;
    } else assert.fail(`Unexpected IN request ${setup.request}`);
    return { status: 'ok', data: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength) };
  }
}
const usb = new UsbModel(), dfu = new Stm32Dfu(usb);
await dfu.connect(); assert.equal(dfu.transferSize, 2048);
const before = await dfu.read(BASE, FLASH_SIZE);
assert.ok(before.every(b => b === 0x5a)); assert.deepEqual(usb.erased, []);
assert.deepEqual(await dfu.flash(firmware), firmware);
assert.deepEqual(usb.erased, sectors.slice(0, 5).map(s => s.address));
assert.ok(usb.memory.slice(0x20000).every(b => b === 0x5a), 'Sectors beyond image remain untouched');
assert.ok(usb.memory.slice(firmware.length, 0x20000).every(b => b === 0xff), 'Remaining bytes of erased sector are erased');
await assert.rejects(() => dfu.read(BASE - 4, 4));
await assert.rejects(() => dfu.read(BASE, FLASH_SIZE + 1));
usb.corrupt = true;
await assert.rejects(() => dfu.flash(firmware), /không khớp/);
usb.corrupt = false; usb.code = 3;
await assert.rejects(() => dfu.idle(), /chưa sẵn sàng/);
usb.code = 0; usb.state = 10; await dfu.idle(); assert.equal(usb.state, 2);
const wrongDevice = new Stm32Dfu({ vendorId: 0x0483, productId: 0x5740 });
await assert.rejects(() => wrongDevice.connect(), /0483:DF11/);
const short = new Stm32Dfu({ controlTransferIn: async () => ({ status: 'ok', data: new DataView(new ArrayBuffer(2)) }) });
await assert.rejects(() => short.status(), /thiếu dữ liệu/);
assert.ok(usb.events.every(([request, value, length]) => request !== 1 || value !== 0 || length === 5), 'No mass erase or unprotect');
console.log('PASS: binary validation, descriptors, backup, stateful erase/write/readback, final partial block, preserved sectors, mismatch, status errors, range and device guards. Hardware not tested.');
