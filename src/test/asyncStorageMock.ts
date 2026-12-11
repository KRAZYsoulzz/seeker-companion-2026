const memory = new Map<string, string>();

const storage = {
  getItem: async (key: string) => (memory.has(key) ? memory.get(key)! : null),
  setItem: async (key: string, value: string) => {
    memory.set(key, value);
  },
  removeItem: async (key: string) => {
    memory.delete(key);
  },
  clear: async () => {
    memory.clear();
  },
};

export default storage;
