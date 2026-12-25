// Reader for the NumPy array files returned by the imagery service.
const TYPES = { '|u1': Uint8Array, '<u2': Uint16Array, '<i2': Int16Array, '<f4': Float32Array, '<f8': Float64Array };
export function readNpy(buffer) {
  const v = new DataView(buffer);
  if (v.getUint8(0) !== 0x93) throw new Error('Not a NumPy file');
  const major = v.getUint8(6);
  const start = major > 1 ? 12 : 10;
  const len = major > 1 ? v.getUint32(8, true) : v.getUint16(8, true);
  const head = new TextDecoder('latin1').decode(buffer.slice(start, start + len));
  const type = /'descr': '([^']+)'/.exec(head)?.[1];
  const shape = /'shape': \(([^)]*)\)/.exec(head)?.[1].split(',').map((x) => x.trim()).filter(Boolean).map(Number);
  const Arr = TYPES[type];
  if (!Arr || !shape || /'fortran_order': True/.test(head)) throw new Error('Unsupported NumPy layout');
  return { shape, data: new Arr(buffer.slice(start + len)) };
}
