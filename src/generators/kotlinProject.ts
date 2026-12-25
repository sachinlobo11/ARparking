import { ALLOY_MAP } from '../data/alloys';
import type { BarConfig, KotlinProjectFile } from '../types/ar';

function fmt(n: number, digits = 3): string {
  return `${n.toFixed(digits)}f`;
}

export function generateKotlinProject(
  config: BarConfig,
  rotationDeg = 0,
): KotlinProjectFile[] {
  const alloy = ALLOY_MAP[config.alloyId];
  const len = config.dimensions.length;
  const wid = config.dimensions.width;
  const hgt = config.dimensions.height;
  const [r, g, b] = alloy.rgbFloat;
  const roughness = config.roughness;
  const metalness = alloy.metalness;
  const showGrid = config.showPlaneGrid;
  const showShadow = config.showContactShadow;
  const maxAnchors = config.maxAnchors;

  const settingsGradle = `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "MetalBarAR"
include(":app")
`;

  const rootBuildGradle = `plugins {
    id("com.android.application") version "8.7.2" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
}
`;

  const gradleProperties = `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`;

  const appBuildGradle = `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.example.metalbarar"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.example.metalbarar"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")

    // Google ARCore SDK — zero deprecated Sceneform dependency required
    implementation("com.google.ar:core:1.45.0")
}
`;

  const manifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.CAMERA" />
    <uses-feature
        android:name="android.hardware.camera.ar"
        android:required="true" />
    <uses-feature
        android:glEsVersion="0x00030000"
        android:required="true" />

    <application
        android:allowBackup="true"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.MetalBarAR">

        <meta-data
            android:name="com.google.ar.core"
            android:value="required" />

        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|screenLayout"
            android:exported="true"
            android:screenOrientation="portrait"
            android:theme="@style/Theme.MetalBarAR">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;

  const stringsXml = `<resources>
    <string name="app_name">Metal Bar AR</string>
    <string name="hint_scan">Move phone slowly to detect the floor plane</string>
    <string name="hint_tap">Tap detected floor grid to place a ${alloy.name} bar</string>
    <string name="action_undo">Undo</string>
    <string name="action_clear">Clear</string>
    <string name="action_grid">Grid</string>
    <string name="action_rotate">Rotate 45°</string>
    <string name="camera_permission_required">Camera permission is required for AR floor placement.</string>
</resources>
`;

  const themesXml = `<resources>
    <style name="Theme.MetalBarAR" parent="Theme.Material3.Dark.NoActionBar">
        <item name="android:windowFullscreen">true</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
    </style>
</resources>
`;

  const activityMainXml = `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#121418">

    <android.opengl.GLSurfaceView
        android:id="@+id/surfaceView"
        android:layout_width="match_parent"
        android:layout_height="match_parent" />

    <TextView
        android:id="@+id/statusHint"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_gravity="top|center_horizontal"
        android:layout_marginTop="48dp"
        android:background="#B314161A"
        android:paddingHorizontal="16dp"
        android:paddingVertical="8dp"
        android:text="@string/hint_scan"
        android:textColor="#F4F5F7"
        android:textSize="13sp" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_gravity="bottom"
        android:layout_marginBottom="32dp"
        android:layout_marginHorizontal="16dp"
        android:background="#CC14161A"
        android:gravity="center"
        android:orientation="horizontal"
        android:padding="10dp">

        <com.google.android.material.button.MaterialButton
            android:id="@+id/btnRotate"
            style="@style/Widget.Material3.Button.TextButton"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:text="@string/action_rotate"
            android:textColor="#F4F5F7"
            android:textSize="12sp" />

        <com.google.android.material.button.MaterialButton
            android:id="@+id/btnGrid"
            style="@style/Widget.Material3.Button.TextButton"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:text="@string/action_grid"
            android:textColor="#F59E0B"
            android:textSize="12sp" />

        <com.google.android.material.button.MaterialButton
            android:id="@+id/btnUndo"
            style="@style/Widget.Material3.Button.TextButton"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:text="@string/action_undo"
            android:textColor="#F4F5F7"
            android:textSize="12sp" />

        <com.google.android.material.button.MaterialButton
            android:id="@+id/btnClear"
            style="@style/Widget.Material3.Button.TextButton"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:text="@string/action_clear"
            android:textColor="#F4F5F7"
            android:textSize="12sp" />
    </LinearLayout>
</FrameLayout>
`;

  const mainActivityKt = `package com.example.metalbarar

import android.Manifest
import android.content.pm.PackageManager
import android.opengl.GLSurfaceView
import android.os.Bundle
import android.util.Log
import android.view.GestureDetector
import android.view.MotionEvent
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.android.material.button.MaterialButton
import com.google.ar.core.Anchor
import com.google.ar.core.ArCoreApk
import com.google.ar.core.Config
import com.google.ar.core.Plane
import com.google.ar.core.Session
import com.google.ar.core.TrackingState
import com.google.ar.core.exceptions.CameraNotAvailableException
import com.google.ar.core.exceptions.UnavailableException
import java.util.concurrent.ConcurrentLinkedQueue

/**
 * Main ARCore activity for placing a procedural brushed ${alloy.name} bar
 * (${(len * 100).toFixed(1)} cm x ${(wid * 100).toFixed(1)} cm x ${(hgt * 100).toFixed(1)} cm)
 * onto a detected horizontal floor plane.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var surfaceView: GLSurfaceView
    private lateinit var statusHint: TextView
    private lateinit var renderer: MetalBarRenderer

    private var session: Session? = null
    private var installRequested = false

    private val tapQueue = ConcurrentLinkedQueue<MotionEvent>()
    private val anchors = ArrayList<Anchor>()
    private val anchorRotations = ArrayList<Float>()
    private var nextRotationDeg = ${rotationDeg.toFixed(1)}f

    private lateinit var gestureDetector: GestureDetector

    private val cameraPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (!granted) {
                Toast.makeText(
                    this,
                    getString(R.string.camera_permission_required),
                    Toast.LENGTH_LONG
                ).show()
                finish()
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        surfaceView = findViewById(R.id.surfaceView)
        statusHint = findViewById(R.id.statusHint)

        renderer = MetalBarRenderer(
            context = this,
            tapQueue = tapQueue,
            anchors = anchors,
            anchorRotations = anchorRotations,
            onFloorDetected = { hasFloor ->
                runOnUiThread {
                    statusHint.text = if (hasFloor) {
                        getString(R.string.hint_tap)
                    } else {
                        getString(R.string.hint_scan)
                    }
                }
            },
            onHandleTap = { frame, tap ->
                if (frame.camera.trackingState != TrackingState.TRACKING) return@MetalBarRenderer
                for (hit in frame.hitTest(tap)) {
                    val trackable = hit.trackable
                    if (trackable is Plane &&
                        trackable.type == Plane.Type.HORIZONTAL_UPWARD_FACING &&
                        trackable.isPoseInPolygon(hit.hitPose)
                    ) {
                        synchronized(anchors) {
                            if (anchors.size >= MAX_ANCHORS) {
                                anchors.removeAt(0).detach()
                                anchorRotations.removeAt(0)
                            }
                            anchors.add(hit.createAnchor())
                            anchorRotations.add(nextRotationDeg)
                        }
                        break
                    }
                }
            }
        )

        gestureDetector = GestureDetector(
            this,
            object : GestureDetector.SimpleOnGestureListener() {
                override fun onSingleTapUp(e: MotionEvent): Boolean {
                    tapQueue.offer(MotionEvent.obtain(e))
                    return true
                }

                override fun onDown(e: MotionEvent): Boolean = true
            }
        )

        surfaceView.preserveEGLContextOnPause = true
        surfaceView.setEGLContextClientVersion(3)
        surfaceView.setEGLConfigChooser(8, 8, 8, 8, 16, 0)
        surfaceView.setRenderer(renderer)
        surfaceView.renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY
        surfaceView.setOnTouchListener { _, event -> gestureDetector.onTouchEvent(event) }

        findViewById<MaterialButton>(R.id.btnRotate).setOnClickListener {
            nextRotationDeg = (nextRotationDeg + 45f) % 360f
            synchronized(anchors) {
                if (anchorRotations.isNotEmpty()) {
                    anchorRotations[anchorRotations.lastIndex] = nextRotationDeg
                }
            }
        }

        val btnGrid = findViewById<MaterialButton>(R.id.btnGrid)
        btnGrid.setOnClickListener {
            val enabled = renderer.togglePlaneGrid()
            btnGrid.setTextColor(if (enabled) 0xFFF59E0B.toInt() else 0xFFF4F5F7.toInt())
        }

        findViewById<MaterialButton>(R.id.btnUndo).setOnClickListener {
            synchronized(anchors) {
                if (anchors.isNotEmpty()) {
                    anchors.removeAt(anchors.lastIndex).detach()
                    anchorRotations.removeAt(anchorRotations.lastIndex)
                }
            }
        }

        findViewById<MaterialButton>(R.id.btnClear).setOnClickListener {
            synchronized(anchors) {
                anchors.forEach { it.detach() }
                anchors.clear()
                anchorRotations.clear()
            }
        }
    }

    override fun onResume() {
        super.onResume()

        if (!hasCameraPermission()) {
            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
            return
        }

        try {
            if (session == null) {
                when (ArCoreApk.getInstance().requestInstall(this, !installRequested)) {
                    ArCoreApk.InstallStatus.INSTALL_REQUESTED -> {
                        installRequested = true
                        return
                    }
                    ArCoreApk.InstallStatus.INSTALLED -> Unit
                }

                val arSession = Session(this)
                val config = Config(arSession).apply {
                    planeFindingMode = Config.PlaneFindingMode.HORIZONTAL
                    updateMode = Config.UpdateMode.LATEST_CAMERA_IMAGE
                    lightEstimationMode = Config.LightEstimationMode.ENVIRONMENTAL_HDR
                    focusMode = Config.FocusMode.AUTO
                }
                arSession.configure(config)
                session = arSession
                renderer.attachSession(arSession)
            }

            session?.resume()
            surfaceView.onResume()
        } catch (e: UnavailableException) {
            Log.e(TAG, "ARCore unavailable", e)
            Toast.makeText(this, "ARCore is not available on this device", Toast.LENGTH_LONG).show()
            finish()
        } catch (e: CameraNotAvailableException) {
            Log.e(TAG, "Camera unavailable", e)
            Toast.makeText(this, "Camera unavailable. Restart the app.", Toast.LENGTH_LONG).show()
            session = null
        }
    }

    override fun onPause() {
        super.onPause()
        surfaceView.onPause()
        session?.pause()
    }

    override fun onDestroy() {
        super.onDestroy()
        synchronized(anchors) {
            anchors.forEach { it.detach() }
            anchors.clear()
            anchorRotations.clear()
        }
        session?.close()
        session = null
    }

    private fun hasCameraPermission(): Boolean =
        ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) ==
            PackageManager.PERMISSION_GRANTED

    companion object {
        private const val TAG = "MetalBarAR"
        const val MAX_ANCHORS = ${maxAnchors}
    }
}
`;

  const shaderUtilKt = `package com.example.metalbarar

import android.opengl.GLES30
import android.util.Log

/** Minimal OpenGL ES 3.0 shader compiler and program linker utility. */
object ShaderUtil {

    private const val TAG = "ShaderUtil"

    fun createProgram(vertexSrc: String, fragmentSrc: String): Int {
        val vertex = compile(GLES30.GL_VERTEX_SHADER, vertexSrc)
        val fragment = compile(GLES30.GL_FRAGMENT_SHADER, fragmentSrc)
        val program = GLES30.glCreateProgram()
        GLES30.glAttachShader(program, vertex)
        GLES30.glAttachShader(program, fragment)
        GLES30.glLinkProgram(program)

        val linked = IntArray(1)
        GLES30.glGetProgramiv(program, GLES30.GL_LINK_STATUS, linked, 0)
        if (linked[0] == 0) {
            val info = GLES30.glGetProgramInfoLog(program)
            GLES30.glDeleteProgram(program)
            Log.e(TAG, "Program link failed: $info")
            throw RuntimeException("OpenGL program link failed: $info")
        }

        GLES30.glDeleteShader(vertex)
        GLES30.glDeleteShader(fragment)
        return program
    }

    private fun compile(type: Int, source: String): Int {
        val shader = GLES30.glCreateShader(type)
        GLES30.glShaderSource(shader, source)
        GLES30.glCompileShader(shader)

        val compiled = IntArray(1)
        GLES30.glGetShaderiv(shader, GLES30.GL_COMPILE_STATUS, compiled, 0)
        if (compiled[0] == 0) {
            val info = GLES30.glGetShaderInfoLog(shader)
            GLES30.glDeleteShader(shader)
            Log.e(TAG, "Shader compile failed: $info")
            throw RuntimeException("OpenGL shader compile failed: $info")
        }
        return shader
    }
}
`;

  const rendererKt = `package com.example.metalbarar

import android.content.Context
import android.opengl.GLES11Ext
import android.opengl.GLES30
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import android.view.MotionEvent
import android.view.WindowManager
import com.google.ar.core.Anchor
import com.google.ar.core.Coordinates2d
import com.google.ar.core.Frame
import com.google.ar.core.Plane
import com.google.ar.core.Session
import com.google.ar.core.TrackingState
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.nio.ShortBuffer
import java.util.concurrent.ConcurrentLinkedQueue
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.min

/**
 * Self-contained OpenGL ES 3.0 ARCore renderer.
 * Renders the live camera feed, detected horizontal floor plane grid,
 * soft contact shadow, and a procedurally generated beveled metal bar
 * with GGX brushed metallic shading (zero external .glb/.obj assets needed).
 */
class MetalBarRenderer(
    private val context: Context,
    private val tapQueue: ConcurrentLinkedQueue<MotionEvent>,
    private val anchors: ArrayList<Anchor>,
    private val anchorRotations: ArrayList<Float>,
    private val onFloorDetected: (Boolean) -> Unit,
    private val onHandleTap: (Frame, MotionEvent) -> Unit
) : GLSurfaceView.Renderer {

    private var session: Session? = null
    private var viewportWidth = 1
    private var viewportHeight = 1
    private var viewportChanged = false

    @Volatile
    private var showPlaneGrid = ${showGrid}
    private var lastFloorState = false

    // Camera background quad
    private var cameraTexId = 0
    private var bgProgram = 0
    private var bgUvsInitialized = false
    private lateinit var bgQuadCoords: FloatBuffer
    private lateinit var bgQuadUvs: FloatBuffer
    private lateinit var bgTransformedUvs: FloatBuffer

    // Metal bar PBR program & buffers
    private var barProgram = 0
    private var barVertexBuffer: FloatBuffer? = null
    private var barIndexBuffer: ShortBuffer? = null
    private var barIndexCount = 0

    // Contact shadow quad
    private var shadowProgram = 0
    private lateinit var shadowVertexBuffer: FloatBuffer

    // Plane grid program
    private var planeProgram = 0

    // Matrices (reused per frame to avoid GC allocations)
    private val viewMatrix = FloatArray(16)
    private val projMatrix = FloatArray(16)
    private val anchorMatrix = FloatArray(16)
    private val modelMatrix = FloatArray(16)
    private val modelViewMatrix = FloatArray(16)
    private val mvpMatrix = FloatArray(16)

    fun attachSession(arSession: Session) {
        session = arSession
        viewportChanged = true
    }

    fun togglePlaneGrid(): Boolean {
        showPlaneGrid = !showPlaneGrid
        return showPlaneGrid
    }

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        GLES30.glClearColor(0.08f, 0.09f, 0.11f, 1.0f)
        GLES30.glEnable(GLES30.GL_DEPTH_TEST)

        setupBackgroundRenderer()
        setupMetalBarGeometry(BAR_LENGTH_M, BAR_WIDTH_M, BAR_HEIGHT_M, BEVEL_M)
        setupShadowRenderer()
        setupPlaneRenderer()
    }

    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        viewportWidth = width
        viewportHeight = height
        viewportChanged = true
        GLES30.glViewport(0, 0, width, height)
    }

    override fun onDrawFrame(gl: GL10?) {
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT or GLES30.GL_DEPTH_BUFFER_BIT)
        val arSession = session ?: return

        if (viewportChanged) {
            val rotation = displayRotation()
            arSession.setDisplayGeometry(rotation, viewportWidth, viewportHeight)
            viewportChanged = false
        }

        val frame = try {
            arSession.setCameraTextureName(cameraTexId)
            arSession.update()
        } catch (_: Throwable) {
            return
        }

        // Process queued tap events
        tapQueue.poll()?.let { tap ->
            onHandleTap(frame, tap)
            tap.recycle()
        }

        // 1. Draw live AR camera passthrough
        drawCameraBackground(frame)

        val camera = frame.camera
        if (camera.trackingState != TrackingState.TRACKING) return

        camera.getProjectionMatrix(projMatrix, 0, 0.05f, 100f)
        camera.getViewMatrix(viewMatrix, 0)

        // Check horizontal floor detection
        val planes = arSession.getAllTrackables(Plane::class.java)
            .filter {
                it.trackingState == TrackingState.TRACKING &&
                    it.type == Plane.Type.HORIZONTAL_UPWARD_FACING &&
                    it.subsumedBy == null
            }

        val hasFloor = planes.isNotEmpty()
        if (hasFloor != lastFloorState) {
            lastFloorState = hasFloor
            onFloorDetected(hasFloor)
        }

        // 2. Draw detected floor plane grid
        if (showPlaneGrid) {
            drawDetectedPlanes(planes)
        }

        // 3. Light estimation from ARCore Environmental HDR (with graceful fallback)
        val mainLightDir = floatArrayOf(0.45f, 0.85f, 0.35f)
        val mainLightColor = floatArrayOf(1.1f, 1.07f, 1.02f)
        val lightEstimate = frame.lightEstimate
        if (lightEstimate.state == com.google.ar.core.LightEstimate.State.VALID) {
            val dir = lightEstimate.environmentalHdrMainLightDirection
            val intensity = lightEstimate.environmentalHdrMainLightIntensity
            if (dir != null && intensity != null) {
                mainLightDir[0] = dir[0]
                mainLightDir[1] = dir[1]
                mainLightDir[2] = dir[2]
                mainLightColor[0] = intensity[0].coerceIn(0.6f, 1.8f)
                mainLightColor[1] = intensity[1].coerceIn(0.6f, 1.8f)
                mainLightColor[2] = intensity[2].coerceIn(0.6f, 1.8f)
            }
        }

        // 4. Draw each anchored metal bar (bottom-center flush on floor y = 0)
        synchronized(anchors) {
            for (i in anchors.indices) {
                val anchor = anchors[i]
                if (anchor.trackingState != TrackingState.TRACKING) continue
                anchor.pose.toMatrix(anchorMatrix, 0)

                Matrix.rotateM(modelMatrix, 0, anchorMatrix, 0, anchorRotations[i], 0f, 1f, 0f)
                Matrix.multiplyMM(modelViewMatrix, 0, viewMatrix, 0, modelMatrix, 0)
                Matrix.multiplyMM(mvpMatrix, 0, projMatrix, 0, modelViewMatrix, 0)

                if (SHOW_CONTACT_SHADOW) {
                    drawContactShadow(mvpMatrix)
                }
                drawMetalBar(modelMatrix, mvpMatrix, mainLightDir, mainLightColor)
            }
        }
    }

    private fun setupBackgroundRenderer() {
        val textures = IntArray(1)
        GLES30.glGenTextures(1, textures, 0)
        cameraTexId = textures[0]
        GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, cameraTexId)
        GLES30.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)

        bgQuadCoords = floatBuffer(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f))
        bgQuadUvs = floatBuffer(floatArrayOf(0f, 1f, 1f, 1f, 0f, 0f, 1f, 0f))
        bgTransformedUvs = floatBuffer(FloatArray(8))

        val vs = """
            #version 300 es
            layout(location = 0) in vec4 aPos;
            layout(location = 1) in vec2 aTex;
            out vec2 vTex;
            void main() {
                vTex = aTex;
                gl_Position = aPos;
            }
        """.trimIndent()

        val fs = """
            #version 300 es
            #extension GL_OES_EGL_image_external_essl3 : require
            precision mediump float;
            uniform samplerExternalOES uTexture;
            in vec2 vTex;
            out vec4 fragColor;
            void main() {
                fragColor = texture(uTexture, vTex);
            }
        """.trimIndent()

        bgProgram = ShaderUtil.createProgram(vs, fs)
    }

    private fun drawCameraBackground(frame: Frame) {
        if (!bgUvsInitialized || frame.hasDisplayGeometryChanged()) {
            frame.transformCoordinates2d(
                Coordinates2d.OPENGL_NORMALIZED_DEVICE_COORDINATES,
                bgQuadCoords,
                Coordinates2d.TEXTURE_NORMALIZED,
                bgTransformedUvs
            )
            bgUvsInitialized = true
        }

        GLES30.glDisable(GLES30.GL_DEPTH_TEST)
        GLES30.glDepthMask(false)
        GLES30.glUseProgram(bgProgram)

        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, cameraTexId)

        GLES30.glEnableVertexAttribArray(0)
        GLES30.glVertexAttribPointer(0, 2, GLES30.GL_FLOAT, false, 0, bgQuadCoords)
        GLES30.glEnableVertexAttribArray(1)
        GLES30.glVertexAttribPointer(1, 2, GLES30.GL_FLOAT, false, 0, bgTransformedUvs)
        GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

        GLES30.glDisableVertexAttribArray(0)
        GLES30.glDisableVertexAttribArray(1)
        GLES30.glDepthMask(true)
        GLES30.glEnable(GLES30.GL_DEPTH_TEST)
    }

    /**
     * Generates a solid rectangular metal bar pivoted at bottom-center (y = 0)
     * with flat-shaded crisp edges and brushed longitudinal UVs.
     */
    private fun setupMetalBarGeometry(length: Float, width: Float, height: Float, bevel: Float) {
        val hx = length * 0.5f
        val hz = width * 0.5f
        val b = min(bevel, min(height, width) * 0.25f)

        // Vertex layout: x, y, z, nx, ny, nz, u, v
        val verts = ArrayList<Float>()
        val indices = ArrayList<Short>()

        fun addQuad(
            p0: FloatArray, p1: FloatArray, p2: FloatArray, p3: FloatArray,
            n: FloatArray, uMax: Float, vMax: Float
        ) {
            val base = (verts.size / 8).toShort()
            val pts = arrayOf(p0, p1, p2, p3)
            val uvs = arrayOf(
                floatArrayOf(0f, 0f),
                floatArrayOf(uMax, 0f),
                floatArrayOf(uMax, vMax),
                floatArrayOf(0f, vMax)
            )
            for (i in 0..3) {
                verts.add(pts[i][0]); verts.add(pts[i][1]); verts.add(pts[i][2])
                verts.add(n[0]); verts.add(n[1]); verts.add(n[2])
                verts.add(uvs[i][0]); verts.add(uvs[i][1])
            }
            indices.add(base); indices.add((base + 1).toShort()); indices.add((base + 2).toShort())
            indices.add(base); indices.add((base + 2).toShort()); indices.add((base + 3).toShort())
        }

        // Top inset face (y = height)
        addQuad(
            floatArrayOf(-hx + b, height, hz - b),
            floatArrayOf(hx - b, height, hz - b),
            floatArrayOf(hx - b, height, -hz + b),
            floatArrayOf(-hx + b, height, -hz + b),
            floatArrayOf(0f, 1f, 0f), 1f, 1f
        )
        // Bottom face (y = 0, resting flush on detected floor)
        addQuad(
            floatArrayOf(-hx, 0f, -hz),
            floatArrayOf(hx, 0f, -hz),
            floatArrayOf(hx, 0f, hz),
            floatArrayOf(-hx, 0f, hz),
            floatArrayOf(0f, -1f, 0f), 1f, 1f
        )
        // Front vertical face (+Z)
        addQuad(
            floatArrayOf(-hx, 0f, hz),
            floatArrayOf(hx, 0f, hz),
            floatArrayOf(hx, height - b, hz),
            floatArrayOf(-hx, height - b, hz),
            floatArrayOf(0f, 0f, 1f), 1f, 0.35f
        )
        // Back vertical face (-Z)
        addQuad(
            floatArrayOf(hx, 0f, -hz),
            floatArrayOf(-hx, 0f, -hz),
            floatArrayOf(-hx, height - b, -hz),
            floatArrayOf(hx, height - b, -hz),
            floatArrayOf(0f, 0f, -1f), 1f, 0.35f
        )
        // Right end face (+X)
        addQuad(
            floatArrayOf(hx, 0f, hz),
            floatArrayOf(hx, 0f, -hz),
            floatArrayOf(hx, height - b, -hz),
            floatArrayOf(hx, height - b, hz),
            floatArrayOf(1f, 0f, 0f), 0.4f, 0.4f
        )
        // Left end face (-X)
        addQuad(
            floatArrayOf(-hx, 0f, -hz),
            floatArrayOf(-hx, 0f, hz),
            floatArrayOf(-hx, height - b, hz),
            floatArrayOf(-hx, height - b, -hz),
            floatArrayOf(-1f, 0f, 0f), 0.4f, 0.4f
        )

        // 4 top chamfered bevel faces for crisp specular metal highlights
        val d = 0.7071f
        addQuad(
            floatArrayOf(-hx, height - b, hz),
            floatArrayOf(hx, height - b, hz),
            floatArrayOf(hx - b, height, hz - b),
            floatArrayOf(-hx + b, height, hz - b),
            floatArrayOf(0f, d, d), 1f, 0.08f
        )
        addQuad(
            floatArrayOf(hx, height - b, -hz),
            floatArrayOf(-hx, height - b, -hz),
            floatArrayOf(-hx + b, height, -hz + b),
            floatArrayOf(hx - b, height, -hz + b),
            floatArrayOf(0f, d, -d), 1f, 0.08f
        )
        addQuad(
            floatArrayOf(hx, height - b, hz),
            floatArrayOf(hx, height - b, -hz),
            floatArrayOf(hx - b, height, -hz + b),
            floatArrayOf(hx - b, height, hz - b),
            floatArrayOf(d, d, 0f), 0.25f, 0.08f
        )
        addQuad(
            floatArrayOf(-hx, height - b, -hz),
            floatArrayOf(-hx, height - b, hz),
            floatArrayOf(-hx + b, height, hz - b),
            floatArrayOf(-hx + b, height, -hz + b),
            floatArrayOf(-d, d, 0f), 0.25f, 0.08f
        )

        barVertexBuffer = floatBuffer(verts.toFloatArray())
        barIndexBuffer = shortBuffer(indices.toShortArray())
        barIndexCount = indices.size

        val vs = """
            #version 300 es
            layout(location = 0) in vec3 aPos;
            layout(location = 1) in vec3 aNormal;
            layout(location = 2) in vec2 aUv;
            uniform mat4 uModel;
            uniform mat4 uMvp;
            out vec3 vWorldPos;
            out vec3 vNormal;
            out vec2 vUv;
            void main() {
                vec4 worldPos = uModel * vec4(aPos, 1.0);
                vWorldPos = worldPos.xyz;
                vNormal = mat3(uModel) * aNormal;
                vUv = aUv;
                gl_Position = uMvp * vec4(aPos, 1.0);
            }
        """.trimIndent()

        val fs = """
            #version 300 es
            precision highp float;
            uniform vec3 uBaseColor;
            uniform float uRoughness;
            uniform float uMetalness;
            uniform vec3 uLightDir;
            uniform vec3 uLightColor;
            in vec3 vWorldPos;
            in vec3 vNormal;
            in vec2 vUv;
            out vec4 fragColor;

            // Subtle procedural brushed grain along the X length of the bar
            float brushedGrain(vec2 uv) {
                float streak = sin(uv.y * 420.0) * 0.5 + sin(uv.y * 910.0 + uv.x * 9.0) * 0.5;
                return streak * 0.035;
            }

            void main() {
                vec3 N = normalize(vNormal);
                vec3 V = normalize(-vWorldPos);
                vec3 L = normalize(uLightDir);
                vec3 H = normalize(L + V);

                float grain = brushedGrain(vUv);
                float rough = clamp(uRoughness + grain, 0.08, 0.95);
                vec3 baseColor = uBaseColor * (1.0 + grain * 0.6);

                // Simplified GGX specular lobe
                float NdotL = max(dot(N, L), 0.0);
                float NdotH = max(dot(N, H), 0.0);
                float NdotV = max(dot(N, V), 0.001);
                float a2 = rough * rough * rough * rough;
                float denom = (NdotH * NdotH * (a2 - 1.0) + 1.0);
                float D = a2 / max(3.14159 * denom * denom, 0.0001);

                vec3 F0 = mix(vec3(0.04), baseColor, uMetalness);
                vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);
                vec3 specular = (D * F) * 0.25 * uLightColor * NdotL;

                // Studio hemisphere environment reflection approximation
                vec3 R = reflect(-V, N);
                float skyMix = R.y * 0.5 + 0.5;
                vec3 envColor = mix(vec3(0.24, 0.25, 0.28), vec3(0.86, 0.89, 0.94), skyMix);
                float horizonBand = exp(-abs(R.y - 0.15) * 9.0) * 0.45;
                envColor += vec3(horizonBand);

                vec3 diffuse = baseColor * (1.0 - uMetalness) * (0.25 + 0.75 * NdotL);
                vec3 envReflect = envColor * mix(F0, baseColor, 0.5) * (1.0 - rough * 0.68);
                vec3 color = diffuse + specular + envReflect;

                // Subtle ACES-like tone compression & sRGB encode
                color = color / (color + vec3(1.0));
                color = pow(color, vec3(1.0 / 2.2));
                fragColor = vec4(color, 1.0);
            }
        """.trimIndent()

        barProgram = ShaderUtil.createProgram(vs, fs)
    }

    private fun drawMetalBar(
        model: FloatArray,
        mvp: FloatArray,
        lightDir: FloatArray,
        lightColor: FloatArray
    ) {
        val vbo = barVertexBuffer ?: return
        val ibo = barIndexBuffer ?: return
        val stride = 8 * 4

        GLES30.glUseProgram(barProgram)
        GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(barProgram, "uModel"), 1, false, model, 0)
        GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(barProgram, "uMvp"), 1, false, mvp, 0)
        GLES30.glUniform3f(GLES30.glGetUniformLocation(barProgram, "uBaseColor"), METAL_R, METAL_G, METAL_B)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(barProgram, "uRoughness"), METAL_ROUGHNESS)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(barProgram, "uMetalness"), METAL_METALNESS)
        GLES30.glUniform3fv(GLES30.glGetUniformLocation(barProgram, "uLightDir"), 1, lightDir, 0)
        GLES30.glUniform3fv(GLES30.glGetUniformLocation(barProgram, "uLightColor"), 1, lightColor, 0)

        vbo.position(0)
        GLES30.glEnableVertexAttribArray(0)
        GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, stride, vbo)

        vbo.position(3)
        GLES30.glEnableVertexAttribArray(1)
        GLES30.glVertexAttribPointer(1, 3, GLES30.GL_FLOAT, false, stride, vbo)

        vbo.position(6)
        GLES30.glEnableVertexAttribArray(2)
        GLES30.glVertexAttribPointer(2, 2, GLES30.GL_FLOAT, false, stride, vbo)

        ibo.position(0)
        GLES30.glDrawElements(GLES30.GL_TRIANGLES, barIndexCount, GLES30.GL_UNSIGNED_SHORT, ibo)

        GLES30.glDisableVertexAttribArray(0)
        GLES30.glDisableVertexAttribArray(1)
        GLES30.glDisableVertexAttribArray(2)
    }

    private fun setupShadowRenderer() {
        val sx = BAR_LENGTH_M * 0.62f
        val sz = BAR_WIDTH_M * 0.95f
        val y = 0.001f
        shadowVertexBuffer = floatBuffer(
            floatArrayOf(
                -sx, y, sz,  0f, 1f,
                 sx, y, sz,  1f, 1f,
                -sx, y, -sz, 0f, 0f,
                 sx, y, -sz, 1f, 0f
            )
        )

        val vs = """
            #version 300 es
            layout(location = 0) in vec3 aPos;
            layout(location = 1) in vec2 aUv;
            uniform mat4 uMvp;
            out vec2 vUv;
            void main() {
                vUv = aUv;
                gl_Position = uMvp * vec4(aPos, 1.0);
            }
        """.trimIndent()

        val fs = """
            #version 300 es
            precision mediump float;
            in vec2 vUv;
            out vec4 fragColor;
            void main() {
                vec2 d = (vUv - 0.5) * 2.0;
                float alpha = smoothstep(1.0, 0.25, length(d)) * 0.42;
                fragColor = vec4(0.0, 0.0, 0.0, alpha);
            }
        """.trimIndent()

        shadowProgram = ShaderUtil.createProgram(vs, fs)
    }

    private fun drawContactShadow(mvp: FloatArray) {
        GLES30.glEnable(GLES30.GL_BLEND)
        GLES30.glBlendFunc(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA)
        GLES30.glDepthMask(false)

        GLES30.glUseProgram(shadowProgram)
        GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(shadowProgram, "uMvp"), 1, false, mvp, 0)

        shadowVertexBuffer.position(0)
        GLES30.glEnableVertexAttribArray(0)
        GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, 20, shadowVertexBuffer)
        shadowVertexBuffer.position(3)
        GLES30.glEnableVertexAttribArray(1)
        GLES30.glVertexAttribPointer(1, 2, GLES30.GL_FLOAT, false, 20, shadowVertexBuffer)
        GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

        GLES30.glDisableVertexAttribArray(0)
        GLES30.glDisableVertexAttribArray(1)
        GLES30.glDepthMask(true)
        GLES30.glDisable(GLES30.GL_BLEND)
    }

    private fun setupPlaneRenderer() {
        val vs = """
            #version 300 es
            layout(location = 0) in vec2 aLocal;
            uniform mat4 uMvp;
            out vec2 vLocal;
            void main() {
                vLocal = aLocal;
                gl_Position = uMvp * vec4(aLocal.x, 0.0, aLocal.y, 1.0);
            }
        """.trimIndent()

        val fs = """
            #version 300 es
            precision mediump float;
            in vec2 vLocal;
            out vec4 fragColor;
            void main() {
                vec2 g = abs(fract(vLocal * 5.0 - 0.5) - 0.5) / fwidth(vLocal * 5.0);
                float line = 1.0 - min(min(g.x, g.y), 1.0);
                float alpha = line * 0.28 + 0.04;
                fragColor = vec4(0.96, 0.62, 0.04, alpha);
            }
        """.trimIndent()

        planeProgram = ShaderUtil.createProgram(vs, fs)
    }

    private fun drawDetectedPlanes(planes: List<Plane>) {
        GLES30.glEnable(GLES30.GL_BLEND)
        GLES30.glBlendFunc(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA)
        GLES30.glDepthMask(false)
        GLES30.glUseProgram(planeProgram)

        for (plane in planes) {
            val poly = plane.polygon ?: continue
            val vertexCount = poly.limit() / 2
            if (vertexCount < 3) continue

            plane.centerPose.toMatrix(modelMatrix, 0)
            Matrix.multiplyMM(modelViewMatrix, 0, viewMatrix, 0, modelMatrix, 0)
            Matrix.multiplyMM(mvpMatrix, 0, projMatrix, 0, modelViewMatrix, 0)

            GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(planeProgram, "uMvp"), 1, false, mvpMatrix, 0)
            poly.position(0)
            GLES30.glEnableVertexAttribArray(0)
            GLES30.glVertexAttribPointer(0, 2, GLES30.GL_FLOAT, false, 8, poly)
            GLES30.glDrawArrays(GLES30.GL_TRIANGLE_FAN, 0, vertexCount)
            GLES30.glDisableVertexAttribArray(0)
        }

        GLES30.glDepthMask(true)
        GLES30.glDisable(GLES30.GL_BLEND)
    }

    private fun displayRotation(): Int {
        val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        @Suppress("DEPRECATION")
        return windowManager.defaultDisplay.rotation
    }

    private fun floatBuffer(values: FloatArray): FloatBuffer =
        ByteBuffer.allocateDirect(values.size * 4)
            .order(ByteOrder.nativeOrder())
            .asFloatBuffer()
            .apply { put(values); position(0) }

    private fun shortBuffer(values: ShortArray): ShortBuffer =
        ByteBuffer.allocateDirect(values.size * 2)
            .order(ByteOrder.nativeOrder())
            .asShortBuffer()
            .apply { put(values); position(0) }

    companion object {
        // Synced from ARCore Metal Bar Studio
        const val BAR_LENGTH_M = ${fmt(len)}
        const val BAR_WIDTH_M = ${fmt(wid)}
        const val BAR_HEIGHT_M = ${fmt(hgt)}
        const val BEVEL_M = ${fmt(Math.min(0.008, Math.min(wid, hgt) * 0.14))}

        const val METAL_R = ${fmt(r, 2)}
        const val METAL_G = ${fmt(g, 2)}
        const val METAL_B = ${fmt(b, 2)}
        const val METAL_ROUGHNESS = ${fmt(roughness, 2)}
        const val METAL_METALNESS = ${fmt(metalness, 2)}

        const val SHOW_CONTACT_SHADOW = ${showShadow}
    }
}
`;

  const readmeMd = `# Metal Bar AR (Kotlin + ARCore)

A minimal, zero-asset Android **Kotlin** app that detects a horizontal floor plane using **Google ARCore** and places a beveled **${alloy.name}** metal bar flush onto the floor when you tap.

## Current Configured Bar
- **Alloy**: ${alloy.name} (${alloy.grade})
- **Dimensions**: ${(len * 100).toFixed(1)} cm × ${(wid * 100).toFixed(1)} cm × ${(hgt * 100).toFixed(1)} cm
- **Roughness**: ${roughness.toFixed(2)} · **Metalness**: ${metalness.toFixed(2)}
- **Max Anchors**: ${maxAnchors}

## How to Run in Android Studio
1. Open this folder in **Android Studio** (Ladybug or newer recommended).
2. Let Gradle sync. Connect an **ARCore-supported Android device** via USB (USB debugging enabled).
3. Press **Run**. Move the phone slowly toward the floor until the amber grid appears, then tap to place the metal bar.

## Key Files
- \`app/src/main/java/com/example/metalbarar/MainActivity.kt\` — ARCore \`Session\`, runtime camera permission, tap hit-test, anchor creation, and controls.
- \`app/src/main/java/com/example/metalbarar/MetalBarRenderer.kt\` — OpenGL ES 3.0 camera passthrough, plane grid, soft contact shadow, and procedural beveled metal bar with brushed GGX shading.
- \`app/src/main/java/com/example/metalbarar/ShaderUtil.kt\` — GLSL ES 3.0 shader compiler utility.
`;

  return [
    {
      path: 'app/src/main/java/com/example/metalbarar/MainActivity.kt',
      name: 'MainActivity.kt',
      language: 'kotlin',
      description: 'ARCore session lifecycle, camera permission, floor hit-testing, and tap-to-place anchor controls.',
      content: mainActivityKt,
    },
    {
      path: 'app/src/main/java/com/example/metalbarar/MetalBarRenderer.kt',
      name: 'MetalBarRenderer.kt',
      language: 'kotlin',
      description: 'OpenGL ES 3.0 camera feed, horizontal plane grid, contact shadow, and procedural beveled metal bar PBR renderer.',
      content: rendererKt,
    },
    {
      path: 'app/src/main/java/com/example/metalbarar/ShaderUtil.kt',
      name: 'ShaderUtil.kt',
      language: 'kotlin',
      description: 'Helper to compile and link OpenGL ES 3.0 vertex/fragment shaders cleanly.',
      content: shaderUtilKt,
    },
    {
      path: 'app/build.gradle.kts',
      name: 'app/build.gradle.kts',
      language: 'gradle',
      description: 'App module config with com.google.ar:core:1.45.0 dependency.',
      content: appBuildGradle,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      name: 'AndroidManifest.xml',
      language: 'xml',
      description: 'Camera permission, ARCore hardware feature, and required metadata.',
      content: manifest,
    },
    {
      path: 'app/src/main/res/layout/activity_main.xml',
      name: 'activity_main.xml',
      language: 'xml',
      description: 'GLSurfaceView canvas with status hint and Rotate, Grid, Undo, and Clear controls.',
      content: activityMainXml,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      name: 'strings.xml',
      language: 'xml',
      description: 'UI strings and status hints.',
      content: stringsXml,
    },
    {
      path: 'app/src/main/res/values/themes.xml',
      name: 'themes.xml',
      language: 'xml',
      description: 'Fullscreen Material 3 dark theme for camera preview.',
      content: themesXml,
    },
    {
      path: 'build.gradle.kts',
      name: 'build.gradle.kts',
      language: 'gradle',
      description: 'Root Android Gradle Plugin & Kotlin plugin versions.',
      content: rootBuildGradle,
    },
    {
      path: 'settings.gradle.kts',
      name: 'settings.gradle.kts',
      language: 'gradle',
      description: 'Project repositories and :app module include.',
      content: settingsGradle,
    },
    {
      path: 'gradle.properties',
      name: 'gradle.properties',
      language: 'properties',
      description: 'JVM memory and AndroidX flags.',
      content: gradleProperties,
    },
    {
      path: 'README.md',
      name: 'README.md',
      language: 'markdown',
      description: 'Quick-start instructions to open and run in Android Studio.',
      content: readmeMd,
    },
  ];
}
