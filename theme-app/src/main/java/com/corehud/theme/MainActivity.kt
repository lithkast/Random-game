package com.corehud.theme

import android.app.Activity
import android.app.WallpaperManager
import android.content.ComponentName
import android.content.ContentValues
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast

class MainActivity : Activity() {

    private val bg = Color.parseColor("#07090B")
    private val hud = Color.parseColor("#E6EBEE")
    private val dim = Color.parseColor("#7D8891")
    private val accent = Color.parseColor("#FF5A1F")
    private val mono = Typeface.create("monospace", Typeface.NORMAL)
    private val monoBold = Typeface.create("monospace", Typeface.BOLD)

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(24), dp(24), dp(24))
        }
        val scroll = ScrollView(this).apply {
            setBackgroundColor(bg)
            addView(col)
            setOnApplyWindowInsetsListener { v, insets ->
                val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
                insets
            }
        }

        col.addView(label("CORE//HUD", 30, accent, bold = true))
        col.addView(label("MECH HUD THEME KIT  ·  GALAXY Z FOLD 7", 12, dim).apply { setPadding(0, 0, 0, dp(20)) })

        section(col, "01 // LIVE WALLPAPER",
            "Plays the combat boot sequence every time the phone wakes up or you fold/unfold it, then settles into the HUD idle loop. Pick \"Home and lock screens\" when applying.")
        col.addView(button("ACTIVATE LIVE WALLPAPER") { setLiveWallpaper() })
        col.addView(toggle("Idle animation after boot", Prefs.idleLoop(this)) { Prefs.setIdleLoop(this, it) })
        col.addView(toggle("Replay boot on every wake", Prefs.bootOnWake(this)) { Prefs.setBootOnWake(this, it) })

        section(col, "02 // ICONS, AOD + WALLPAPERS",
            "Saves 29 icons, the animated AOD reticle, static wallpapers and the boot videos to Gallery → Albums → CORE_HUD so Theme Park and the AOD settings can pick them.")
        col.addView(button("SAVE ALL TO GALLERY") { exportAll() })

        section(col, "03 // THEME PARK",
            "Good Lock → Theme Park → Icon → Create new, then assign each app its icon from the CORE_HUD album. In Theme Park → Theme, use colours:\n" +
                "  background #07090B   panels #14181C\n  text #E6EBEE   secondary #7D8891\n  accent #FF5A1F")
        col.addView(button("OPEN THEME PARK") { openThemePark() })

        section(col, "04 // ALWAYS ON DISPLAY",
            "Settings → Lock screen and AOD → Always On Display → Clock style → Image → pick aod_reticle.gif from the CORE_HUD album.")

        setContentView(scroll)
    }

    // ------------------------------------------------------------------ UI --
    private fun label(text: String, sp: Int, color: Int, bold: Boolean = false) = TextView(this).apply {
        this.text = text
        textSize = sp.toFloat()
        setTextColor(color)
        typeface = if (bold) monoBold else mono
        letterSpacing = 0.06f
    }

    private fun section(parent: LinearLayout, title: String, body: String) {
        parent.addView(View(this).apply {
            setBackgroundColor(accent)
            layoutParams = LinearLayout.LayoutParams(dp(56), dp(3)).apply { topMargin = dp(28) }
        })
        parent.addView(label(title, 15, hud, bold = true).apply { setPadding(0, dp(10), 0, dp(6)) })
        parent.addView(label(body, 13, dim).apply { setLineSpacing(0f, 1.25f) })
    }

    private fun button(text: String, onClick: () -> Unit) = Button(this).apply {
        this.text = text
        typeface = monoBold
        textSize = 14f
        letterSpacing = 0.1f
        setTextColor(hud)
        isAllCaps = false
        background = GradientDrawable().apply {
            setColor(Color.parseColor("#14181C"))
            setStroke(dp(2), accent)
        }
        stateListAnimator = null
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(52)).apply { topMargin = dp(14) }
        setOnClickListener { onClick() }
    }

    private fun toggle(text: String, initial: Boolean, onChange: (Boolean) -> Unit) = Switch(this).apply {
        this.text = text
        typeface = mono
        textSize = 13f
        setTextColor(hud)
        isChecked = initial
        gravity = Gravity.CENTER_VERTICAL
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(48)).apply { topMargin = dp(6) }
        setOnCheckedChangeListener { _, v -> onChange(v) }
    }

    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_LONG).show()

    // ------------------------------------------------------------- actions --
    private fun setLiveWallpaper() {
        val direct = Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER).putExtra(
            WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT,
            ComponentName(this, HudWallpaperService::class.java)
        )
        try {
            startActivity(direct)
        } catch (e: Exception) {
            try {
                startActivity(Intent(WallpaperManager.ACTION_LIVE_WALLPAPER_CHOOSER))
            } catch (e2: Exception) {
                toast("Couldn't open the wallpaper picker")
            }
        }
    }

    private fun openThemePark() {
        val pm = packageManager
        val launch = pm.getLaunchIntentForPackage("com.samsung.android.themedesigner")
            ?: pm.getLaunchIntentForPackage("com.samsung.android.goodlock")
        if (launch != null) {
            startActivity(launch)
            return
        }
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("samsungapps://ProductDetail/com.samsung.android.goodlock")))
        } catch (e: Exception) {
            toast("Install Good Lock from the Galaxy Store, then add the Theme Park module")
        }
    }

    private fun exportAll() {
        toast("Saving to Gallery…")
        Thread {
            var saved = 0
            var failed = 0
            fun save(asset: String, name: String, mime: String, collection: Uri, dir: String) {
                try {
                    val values = ContentValues().apply {
                        put(MediaStore.MediaColumns.DISPLAY_NAME, name)
                        put(MediaStore.MediaColumns.MIME_TYPE, mime)
                        put(MediaStore.MediaColumns.RELATIVE_PATH, dir)
                        put(MediaStore.MediaColumns.IS_PENDING, 1)
                    }
                    val uri = contentResolver.insert(collection, values) ?: throw IllegalStateException()
                    contentResolver.openOutputStream(uri)!!.use { out -> assets.open(asset).use { it.copyTo(out) } }
                    values.clear()
                    values.put(MediaStore.MediaColumns.IS_PENDING, 0)
                    contentResolver.update(uri, values, null, null)
                    saved++
                } catch (e: Exception) {
                    failed++
                }
            }

            val images = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
            val videos = MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
            removePrevious(images, "Pictures/CORE_HUD")
            removePrevious(videos, "Movies/CORE_HUD")

            assets.list("icons")?.filter { it.endsWith(".png") }?.forEach {
                save("icons/$it", "hud_$it", "image/png", images, "Pictures/CORE_HUD/Icons")
            }
            assets.list("wallpapers")?.filter { it.endsWith(".png") }?.forEach {
                save("wallpapers/$it", it, "image/png", images, "Pictures/CORE_HUD/Wallpapers")
            }
            save("aod_reticle.gif", "aod_reticle.gif", "image/gif", images, "Pictures/CORE_HUD")
            assets.list("videos")?.filter { it.endsWith(".mp4") }?.forEach {
                save("videos/$it", it, "video/mp4", videos, "Movies/CORE_HUD")
            }

            runOnUiThread {
                toast(if (failed == 0) "Saved $saved files to the CORE_HUD album" else "Saved $saved files, $failed failed")
            }
        }.start()
    }

    /** Delete files this app saved earlier so re-exporting doesn't create duplicates. */
    private fun removePrevious(collection: Uri, dir: String) {
        try {
            contentResolver.delete(
                collection,
                "${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ?",
                arrayOf("$dir%")
            )
        } catch (e: Exception) {
            // Files from an older install aren't ours to delete; duplicates are harmless.
        }
    }
}
