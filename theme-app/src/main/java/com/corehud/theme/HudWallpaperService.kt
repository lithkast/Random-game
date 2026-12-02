package com.corehud.theme

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.MediaPlayer
import android.os.Build
import android.service.wallpaper.WallpaperService
import android.view.SurfaceHolder

/**
 * Live wallpaper that plays the combat boot sequence whenever the phone wakes up
 * (or switches between the cover and main screen), then settles into the idle loop.
 */
class HudWallpaperService : WallpaperService() {

    override fun onCreateEngine(): Engine = HudEngine()

    private enum class Mode { NONE, BOOT, IDLE, HOLD }

    inner class HudEngine : Engine() {
        private var player: MediaPlayer? = null
        private var mode = Mode.NONE
        private var screen: String? = null      // "main" or "cover"
        private var bootPending = true
        private var visible = false

        private val screenOff = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                if (Prefs.bootOnWake(this@HudWallpaperService)) bootPending = true
            }
        }

        override fun onCreate(surfaceHolder: SurfaceHolder) {
            super.onCreate(surfaceHolder)
            setOffsetNotificationsEnabled(false)
            val filter = IntentFilter(Intent.ACTION_SCREEN_OFF)
            if (Build.VERSION.SDK_INT >= 33) {
                registerReceiver(screenOff, filter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                registerReceiver(screenOff, filter)
            }
        }

        override fun onDestroy() {
            try { unregisterReceiver(screenOff) } catch (_: IllegalArgumentException) {}
            release()
            super.onDestroy()
        }

        override fun onSurfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
            super.onSurfaceChanged(holder, format, width, height)
            // Main screen is nearly square (2184x1968); the cover screen is tall (1080x2520).
            val s = if (width.toFloat() / height > 0.75f) "main" else "cover"
            if (s != screen) {
                screen = s
                bootPending = true
                if (visible) refresh()
            }
        }

        override fun onSurfaceDestroyed(holder: SurfaceHolder) {
            release()
            super.onSurfaceDestroyed(holder)
        }

        override fun onVisibilityChanged(isVisible: Boolean) {
            visible = isVisible
            if (isVisible) refresh() else if (mode == Mode.IDLE || mode == Mode.BOOT) player?.pause()
        }

        private fun refresh() {
            if (screen == null || !surfaceHolder.surface.isValid) return
            val p = player
            when {
                bootPending -> { bootPending = false; play(Mode.BOOT) }
                p == null -> play(if (Prefs.idleLoop(this@HudWallpaperService)) Mode.IDLE else Mode.HOLD)
                mode == Mode.IDLE || mode == Mode.BOOT -> p.start()
                else -> Unit // HOLD: last frame is already on screen
            }
        }

        private fun play(m: Mode) {
            release()
            val s = screen ?: return
            val size = if (s == "main") "2184x1968" else "1080x2520"
            val file = if (m == Mode.IDLE) "videos/${s}_idle_loop_$size.mp4" else "videos/${s}_boot_$size.mp4"
            val mp = MediaPlayer()
            try {
                assets.openFd(file).use { afd ->
                    mp.setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                }
                mp.setSurface(surfaceHolder.surface)
                mp.setVideoScalingMode(MediaPlayer.VIDEO_SCALING_MODE_SCALE_TO_FIT_WITH_CROPPING)
                mp.setVolume(0f, 0f)
                mp.isLooping = m == Mode.IDLE
                mp.setOnPreparedListener {
                    if (m == Mode.HOLD) {
                        it.seekTo((it.duration - 50).toLong(), MediaPlayer.SEEK_CLOSEST)
                    } else if (visible) {
                        it.start()
                    }
                }
                mp.setOnCompletionListener {
                    if (mode == Mode.BOOT) {
                        if (Prefs.idleLoop(this@HudWallpaperService)) play(Mode.IDLE) else mode = Mode.HOLD
                    }
                }
                mp.setOnErrorListener { _, _, _ -> release(); true }
                player = mp
                mode = m
                mp.prepareAsync()
            } catch (e: Exception) {
                mp.release()
                player = null
                mode = Mode.NONE
            }
        }

        private fun release() {
            player?.let {
                try { it.stop() } catch (_: IllegalStateException) {}
                it.release()
            }
            player = null
            mode = Mode.NONE
        }
    }
}

object Prefs {
    private const val FILE = "corehud"
    private fun sp(c: Context) = c.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    fun idleLoop(c: Context) = sp(c).getBoolean("idle_loop", true)
    fun setIdleLoop(c: Context, v: Boolean) = sp(c).edit().putBoolean("idle_loop", v).apply()
    fun bootOnWake(c: Context) = sp(c).getBoolean("boot_on_wake", true)
    fun setBootOnWake(c: Context, v: Boolean) = sp(c).edit().putBoolean("boot_on_wake", v).apply()
}
