const database = new Promise((resolve, reject) => {
  const request = indexedDB.open("forma-studio", 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore("projects", { keyPath: "id" });
    request.result.createObjectStore("data");
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function run(name, action) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, "readwrite");
    const request = action(tx.objectStore(name));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}
export const all = () => run("projects", (s) => s.getAll());
export const put = (p) => run("projects", (s) => s.put(p));
export const read = (id) => run("data", (s) => s.get(id));
export const save = (id, data) => run("data", (s) => s.put(data, id));
export const drop = (id) =>
  Promise.all(
    ["projects", "data"].map((name) => run(name, (s) => s.delete(id))),
  );
