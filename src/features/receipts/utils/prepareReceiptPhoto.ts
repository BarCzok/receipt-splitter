import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Image } from 'react-native';

export async function prepareReceiptPhoto(uri: string) {
  const { width, height } = await Image.getSize(uri);
  const context = ImageManipulator.manipulate(uri);
  try {
    if (Math.max(width, height) > 3200) {
      context.resize(width > height ? { width: 3200 } : { height: 3200 });
    }
    const image = await context.renderAsync();
    try {
      const photo = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
      const file = new File(photo.uri);
      try {
        if (file.size > 10 * 1024 * 1024) throw new Error('Photo too large');
        return await file.bytes();
      } finally {
        if (photo.uri !== uri && file.exists) file.delete();
      }
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}
