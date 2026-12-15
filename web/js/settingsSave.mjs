// Logic behind instant-apply settings and Save/Discard forms. DOM lives in settingsSaveUi.js.

const same = (a, b) => (Object.is(a, b) || (a && b && typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b)));

export function createAutosave({ initial, save, equals = same }) {
  let saved = initial;
  let target = initial;
  let state = 'idle';
  let seq = 0;
  let applied = 0;
  return {
    saved: () => saved,
    state: () => state,
    async commit(value) {
      if (equals(value, target)) return { ok: true };
      const mine = ++seq;
      target = value;
      state = 'saving';
      try {
        await save(value);
      } catch (error) {
        if (mine === seq) { target = saved; state = 'error'; }
        return { ok: false, error, revertTo: saved };
      }
      if (mine > applied) { applied = mine; saved = value; }
      if (mine === seq) state = 'saved';
      return { ok: true };
    },
  };
}

export function createDirtyForm({ read, save, equals = same, initial }) {
  let base = initial !== undefined ? initial : read();
  return {
    baseline: () => base,
    isDirty: () => !equals(read(), base),
    discard: () => base,
    markClean() { base = read(); },
    async save() {
      const value = read();
      await save(value);
      base = value;
    },
  };
}

export function defaultEvent(tagName, type) {
  if (tagName === 'SELECT') return 'change';
  if (tagName === 'TEXTAREA') return 'blur';
  return ['checkbox', 'radio', 'range', 'color'].includes(type) ? 'change' : 'blur';
}
