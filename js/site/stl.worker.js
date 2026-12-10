// Parses STL files off the main thread so the page never freezes (module worker).
import { parseStl } from '../shared/stl.js';

self.onmessage = (e) => {
  try {
    const { positions, normals, triangles } = parseStl(e.data.buffer);
    self.postMessage({ ok: true, positions, normals, triangles }, [positions.buffer, normals.buffer]);
  } catch (err) {
    self.postMessage({ ok: false, error: err.message });
  }
};
