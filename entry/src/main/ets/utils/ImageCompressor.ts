import { image } from '@kit.ImageKit';
import { util } from '@kit.ArkTS';
import { BusinessError } from '@kit.BasicServicesKit';

// ImageCompressor — 客户端图片压缩
//
// Phase 06 决策（避免 AGC 网关 HTTP 413 Request Entity Too Large）：
//   - 最长边限制 1600px（OCR 识别菜谱手写体足够）
//   - JPEG quality 85（OCR 友好 + 文件小）
//   - 目标输出 ≤ 200KB（远低于 AGC 网关限制）
//
// 不影响原图；不写日志（图片数据敏感）。
//
// Phase 06C OCR 链路修复：
//   compressFromUri(uri) 使用 image.createImageSource(uri) 只接受应用沙箱路径。
//   相册 Picker 返回的 file://media/... URI 必须先用 fileIo.openSync 转成 fd，
//   再调用 compressFromFd(fd)。

const MAX_LONG_EDGE_PX: number = 1600;
const JPEG_QUALITY: number = 85;

export class ImageCompressor {
  // 压缩文件描述符 (fd) 指向的图片
  // 推荐路径：相册 Picker URI → fileIo.openSync → fd → 本方法
  // 返回压缩后 JPEG 字节 (ArrayBuffer)
  // 失败抛 Error（不静默吞）
  static async compressFromFd(fd: number): Promise<ArrayBuffer> {
    // 1. 从 fd 创建 ImageSource（兼容媒体文件 URI）
    const imageSource: image.ImageSource = image.createImageSource(fd);

    // 2. 读原图尺寸
    const originalInfo: image.ImageInfo = imageSource.getImageInfoSync();
    const originalWidth: number = originalInfo.size.width;
    const originalHeight: number = originalInfo.size.height;

    // 3. 计算缩放比
    const longEdge: number = Math.max(originalWidth, originalHeight);
    let scale: number = 1.0;
    if (longEdge > MAX_LONG_EDGE_PX) {
      scale = MAX_LONG_EDGE_PX / longEdge;
    }

    // 4. 创建 PixelMap（RGBA_8888 + editable=true 后续可缩放）
    const decodingOpts: image.DecodingOptions = {
      editable: true,
      desiredPixelFormat: image.PixelMapFormat.RGBA_8888,
    };
    const pixelMap: image.PixelMap = imageSource.createPixelMapSync(decodingOpts);

    // 5. 缩放（仅当需要；scale 走 callback 形式）
    let finalPixelMap: image.PixelMap = pixelMap;
    if (scale < 1.0) {
      finalPixelMap = await new Promise<image.PixelMap>((resolve, reject) => {
        pixelMap.scale(scale, scale, (err: BusinessError): void => {
          if (err) {
            reject(err);
          } else {
            // scale 在 callback 中"in-place 缩放"，pixelMap 自身就是缩放后的
            resolve(pixelMap);
          }
        });
      });
    }

    // 6. JPEG 编码
    const packOpts: image.PackingOption = {
      format: 'image/jpeg',
      quality: JPEG_QUALITY,
    };
    const imagePacker: image.ImagePacker = image.createImagePacker();
    const data: ArrayBuffer = await imagePacker.packToData(finalPixelMap, packOpts);

    // 7. 释放资源
    imageSource.release();
    finalPixelMap.release();
    imagePacker.release();

    return data;
  }

  // 压缩 URI 指向的图片（仅适用于应用沙箱路径）
  // 对于相册 Picker 返回的 URI，请使用 compressFromFd 代替
  static async compressFromUri(uri: string): Promise<ArrayBuffer> {
    // 1. 创建 ImageSource（仅沙箱路径有效）
    const imageSource: image.ImageSource = image.createImageSource(uri);

    // 2. 读原图尺寸
    const originalInfo: image.ImageInfo = imageSource.getImageInfoSync();
    const originalWidth: number = originalInfo.size.width;
    const originalHeight: number = originalInfo.size.height;

    // 3. 计算缩放比
    const longEdge: number = Math.max(originalWidth, originalHeight);
    let scale: number = 1.0;
    if (longEdge > MAX_LONG_EDGE_PX) {
      scale = MAX_LONG_EDGE_PX / longEdge;
    }

    // 4. 创建 PixelMap（RGBA_8888 + editable=true 后续可缩放）
    const decodingOpts: image.DecodingOptions = {
      editable: true,
      desiredPixelFormat: image.PixelMapFormat.RGBA_8888,
    };
    const pixelMap: image.PixelMap = imageSource.createPixelMapSync(decodingOpts);

    // 5. 缩放（仅当需要；scale 走 callback 形式）
    let finalPixelMap: image.PixelMap = pixelMap;
    if (scale < 1.0) {
      finalPixelMap = await new Promise<image.PixelMap>((resolve, reject) => {
        pixelMap.scale(scale, scale, (err: BusinessError): void => {
          if (err) {
            reject(err);
          } else {
            // scale 在 callback 中"in-place 缩放"，pixelMap 自身就是缩放后的
            resolve(pixelMap);
          }
        });
      });
    }

    // 6. JPEG 编码
    const packOpts: image.PackingOption = {
      format: 'image/jpeg',
      quality: JPEG_QUALITY,
    };
    const imagePacker: image.ImagePacker = image.createImagePacker();
    const data: ArrayBuffer = await imagePacker.packToData(finalPixelMap, packOpts);

    // 7. 释放资源
    imageSource.release();
    finalPixelMap.release();
    imagePacker.release();

    return data;
  }

  // 把 ArrayBuffer 编码为带前缀的 base64 data URL
  // 输入：JPEG ArrayBuffer
  // 输出：data:image/jpeg;base64,XXXX...
  static encodeAsDataUrl(buf: ArrayBuffer): string {
    const helper: util.Base64Helper = new util.Base64Helper();
    const b64: string = helper.encodeToStringSync(new Uint8Array(buf));
    return `data:image/jpeg;base64,${b64}`;
  }
}

export default ImageCompressor;
