import { File } from 'expo-file-system';

/** The JPEG bytes of a photo taken with the in-app camera (phones). Web: photo-bytes.web.ts */
export async function photoBytes(uri: string): Promise<ArrayBuffer> {
  const bytes = await new File(uri).bytes();
  return bytes.slice().buffer as ArrayBuffer;
}
