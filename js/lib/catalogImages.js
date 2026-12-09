export const photoTypes = ["image/jpeg", "image/png", "image/webp"];

export async function preparePhoto(file) {
  if (!photoTypes.includes(file.type) || file.size > 12 * 1024 * 1024) throw new Error("Choose a JPEG, PNG, or WebP under 12 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("The image could not be decoded.");
    const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo resize is unavailable.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const result = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", .82));
    if (!result || result.size > 1024 * 1024) throw new Error("Choose a smaller image.");
    return result;
  } catch {
    throw new Error("Could not prepare this photo. Choose another JPEG, PNG, or WebP.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function photoPayload(photo) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ type: photo.type, data: reader.result.split(",")[1] });
    reader.onerror = () => reject(new Error("Could not read the photo."));
    reader.readAsDataURL(photo);
  });
}
