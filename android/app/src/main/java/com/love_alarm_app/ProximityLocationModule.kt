package com.love_alarm_app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class ProximityLocationModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "ProximityLocation"

  @ReactMethod
  fun start(apiUrl: String, token: String, promise: Promise) {
    try {
      val fineLocationGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
      val coarseLocationGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
      if (!fineLocationGranted && !coarseLocationGranted) {
        promise.reject("LOCATION_PERMISSION_REQUIRED", "Allow location access before enabling Amorvi proximity.")
        return
      }
      val intent = Intent(context, ProximityLocationService::class.java).apply {
        action = ProximityLocationService.ACTION_START
        putExtra(ProximityLocationService.EXTRA_API_URL, apiUrl)
        putExtra(ProximityLocationService.EXTRA_TOKEN, token)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ContextCompat.startForegroundService(context, intent) else context.startService(intent)
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("PROXIMITY_START_FAILED", error)
    }
  }

  @ReactMethod
  fun stop(promise: Promise) {
    try {
      context.getSharedPreferences("amorvi_proximity", android.content.Context.MODE_PRIVATE).edit().clear().apply()
      context.stopService(Intent(context, ProximityLocationService::class.java))
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("PROXIMITY_STOP_FAILED", error)
    }
  }
}
