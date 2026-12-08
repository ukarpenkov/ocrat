const CHUNK_SIZE = 8 * 1024 * 1024;

export async function withTempImage(image, recognize) {
  const { filesystem, os } = Neutralino;
  const dir = await filesystem.getJoinedPath(await os.getPath("temp"), "ocrat");
  try {
    await filesystem.createDirectory(dir);
  } catch (error) {
    if (!(await filesystem.getStats(dir)).isDirectory) throw error;
  }
  const path = await filesystem.getJoinedPath(dir, `frame-${crypto.randomUUID()}.tmp`);
  try {
    await filesystem.writeBinaryFile(path, await image.slice(0, CHUNK_SIZE).arrayBuffer());
    for (let offset = CHUNK_SIZE; offset < image.size; offset += CHUNK_SIZE) {
      await filesystem.appendBinaryFile(path, await image.slice(offset, offset + CHUNK_SIZE).arrayBuffer());
    }
    return await recognize(path);
  } finally {
    await filesystem.remove(path).catch(() => {});
  }
}
