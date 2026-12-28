package com.mattermost.helpers

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.net.Uri
import androidx.exifinterface.media.ExifInterface
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

class ImageCropModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "ImageCropModule"

    @ReactMethod
    fun cropSquare(
        sourceUri: String,
        cropX: Double,
        cropY: Double,
        cropWidth: Double,
        cropHeight: Double,
        outputSize: Int,
        promise: Promise
    ) {
        Thread {
            var decoded: Bitmap? = null
            var oriented: Bitmap? = null
            var cropped: Bitmap? = null
            try {
                val uri = if (sourceUri.startsWith("content://") || sourceUri.startsWith("file://")) {
                    Uri.parse(sourceUri)
                } else {
                    Uri.fromFile(File(sourceUri))
                }

                // Read EXIF orientation first
                var rotationDegrees = 0f
                var flipHorizontal = false
                reactContext.contentResolver.openInputStream(uri)?.use { stream ->
                    try {
                        val exif = ExifInterface(stream)
                        when (exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                            ExifInterface.ORIENTATION_ROTATE_90 -> rotationDegrees = 90f
                            ExifInterface.ORIENTATION_ROTATE_180 -> rotationDegrees = 180f
                            ExifInterface.ORIENTATION_ROTATE_270 -> rotationDegrees = 270f
                            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> flipHorizontal = true
                            ExifInterface.ORIENTATION_FLIP_VERTICAL -> {
                                rotationDegrees = 180f
                                flipHorizontal = true
                            }
                            ExifInterface.ORIENTATION_TRANSPOSE -> {
                                rotationDegrees = 90f
                                flipHorizontal = true
                            }
                            ExifInterface.ORIENTATION_TRANSVERSE -> {
                                rotationDegrees = 270f
                                flipHorizontal = true
                            }
                        }
                    } catch (_: Exception) {
                        // Ignore EXIF errors for formats without EXIF headers
                    }
                }

                // Decode bounds to downsample huge photos safely
                val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                reactContext.contentResolver.openInputStream(uri)?.use { stream ->
                    BitmapFactory.decodeStream(stream, null, bounds)
                }

                var sampleSize = 1
                val maxDimension = 2048
                while ((bounds.outWidth / sampleSize) > maxDimension || (bounds.outHeight / sampleSize) > maxDimension) {
                    sampleSize *= 2
                }

                val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
                decoded = reactContext.contentResolver.openInputStream(uri)?.use { stream ->
                    BitmapFactory.decodeStream(stream, null, decodeOpts)
                } ?: throw IllegalStateException("Could not decode image from $sourceUri")

                // Apply EXIF rotation/flip so crop coordinates match what the user saw
                oriented = if (rotationDegrees != 0f || flipHorizontal) {
                    val matrix = Matrix()
                    if (flipHorizontal) {
                        matrix.postScale(-1f, 1f)
                    }
                    if (rotationDegrees != 0f) {
                        matrix.postRotate(rotationDegrees)
                    }
                    Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
                } else {
                    decoded
                }

                val imgW = oriented.width
                val imgH = oriented.height

                // Convert normalized coordinates [0..1] to pixel coordinates and clamp safely
                val left = (cropX * imgW).roundToInt().coerceIn(0, max(0, imgW - 1))
                val top = (cropY * imgH).roundToInt().coerceIn(0, max(0, imgH - 1))
                val width = (cropWidth * imgW).roundToInt().coerceIn(1, max(1, imgW - left))
                val height = (cropHeight * imgH).roundToInt().coerceIn(1, max(1, imgH - top))

                val targetSize = min(max(outputSize, 64), 1024)
                cropped = Bitmap.createBitmap(targetSize, targetSize, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(cropped)
                val srcRect = Rect(left, top, left + width, top + height)
                val dstRect = Rect(0, 0, targetSize, targetSize)
                val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
                canvas.drawBitmap(oriented, srcRect, dstRect, paint)

                val outFile = File(reactContext.cacheDir, "avatar_crop_${System.currentTimeMillis()}.jpg")
                FileOutputStream(outFile).use { out ->
                    cropped.compress(Bitmap.CompressFormat.JPEG, 92, out)
                }

                val result = Arguments.createMap().apply {
                    putString("uri", "file://${outFile.absolutePath}")
                    putString("path", outFile.absolutePath)
                    putInt("width", targetSize)
                    putInt("height", targetSize)
                }
                promise.resolve(result)
            } catch (e: Exception) {
                promise.reject("IMAGE_CROP_ERROR", e.message, e)
            } finally {
                if (oriented != null && oriented !== decoded) {
                    oriented.recycle()
                }
                decoded?.recycle()
                cropped?.recycle()
            }
        }.start()
    }
}

class ImageCropPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(ImageCropModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
