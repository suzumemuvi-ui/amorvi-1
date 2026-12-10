package com.love_alarm_app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.location.Location
import android.os.Build
import android.os.IBinder
import android.util.Log
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class ProximityLocationService : Service() {
  private val executor = Executors.newSingleThreadExecutor()
  private val client by lazy { LocationServices.getFusedLocationProviderClient(this) }
  private var callback: LocationCallback? = null

  override fun onCreate() {
    super.onCreate()
    createChannel()
    startForeground(NOTIFICATION_ID, notification())
    requestLocationUpdates()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
      stopSelf()
      return START_NOT_STICKY
    }
    if (intent?.hasExtra(EXTRA_API_URL) == true && intent.hasExtra(EXTRA_TOKEN)) {
      getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        .putString(EXTRA_API_URL, intent.getStringExtra(EXTRA_API_URL))
        .putString(EXTRA_TOKEN, intent.getStringExtra(EXTRA_TOKEN))
        .apply()
    }
    return START_STICKY
  }

  private fun requestLocationUpdates() {
    val request = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 30_000L)
      .setMinUpdateIntervalMillis(15_000L)
      .setMinUpdateDistanceMeters(3f)
      .build()
    callback = object : LocationCallback() {
      override fun onLocationResult(result: LocationResult) {
        result.lastLocation?.let(::sendLocation)
      }
    }
    try {
      client.requestLocationUpdates(request, callback!!, mainLooper)
    } catch (error: SecurityException) {
      Log.w(TAG, "Location permission was revoked", error)
      stopSelf()
    }
  }

  private fun sendLocation(location: Location) {
    val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val apiUrl = prefs.getString(EXTRA_API_URL, null) ?: return
    val token = prefs.getString(EXTRA_TOKEN, null) ?: return
    executor.execute {
      var connection: HttpURLConnection? = null
      try {
        connection = (URL("${apiUrl.trimEnd('/')}/me/location").openConnection() as HttpURLConnection).apply {
          requestMethod = "PATCH"
          connectTimeout = 10_000
          readTimeout = 10_000
          doOutput = true
          setRequestProperty("Authorization", "Bearer $token")
          setRequestProperty("Content-Type", "application/json")
        }
        val body = JSONObject()
          .put("latitude", location.latitude)
          .put("longitude", location.longitude)
          .put("accuracy", location.accuracy.toDouble())
          .toString()
        connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
        val status = connection.responseCode
        if (status in 200..299) {
          val response = JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
          val notifications = response.optJSONArray("notifications")
          if (notifications != null) for (index in 0 until notifications.length()) {
            val event = notifications.optJSONObject(index) ?: continue
            showAlarm(event.optString("id", "${System.currentTimeMillis()}-$index"), event.optString("title", "Amorvi alarm"), event.optString("body", "Someone who likes you is nearby."))
          }
        }
        if (status == 401) {
          prefs.edit().clear().apply()
          stopSelf()
        }
      } catch (error: Exception) {
        Log.w(TAG, "Could not send proximity update", error)
      } finally {
        connection?.disconnect()
      }
    }
  }

  private fun createChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(NotificationManager::class.java)
      manager.createNotificationChannel(NotificationChannel(CHANNEL_ID, "Proximity", NotificationManager.IMPORTANCE_LOW))
    }
  }

  private fun notification(): Notification {
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, CHANNEL_ID) else Notification.Builder(this)
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
    val contentIntent = launchIntent?.let {
      PendingIntent.getActivity(this, NOTIFICATION_ID, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
    builder.setContentTitle("Amorvi proximity is on")
      .setContentText("Your location is used privately to check for nearby rings.")
      .setSmallIcon(applicationInfo.icon)
      .setCategory(Notification.CATEGORY_SERVICE)
      .setOnlyAlertOnce(true)
      .setOngoing(true)
    if (contentIntent != null) builder.setContentIntent(contentIntent)
    return builder.build()
  }

  private fun showAlarm(id: String, title: String, body: String) {
    val activityManager = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    val appForeground = activityManager.runningAppProcesses?.any { process ->
      process.processName == packageName && process.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
    } == true
    if (appForeground) return
    val manager = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(NotificationChannel(ALARM_CHANNEL_ID, "Nearby Amorvi alarms", NotificationManager.IMPORTANCE_HIGH))
    }
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
    val pendingIntent = launchIntent?.let {
      PendingIntent.getActivity(this, id.hashCode(), it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, ALARM_CHANNEL_ID) else Notification.Builder(this)
    builder.setContentTitle(title).setContentText(body).setSmallIcon(applicationInfo.icon).setAutoCancel(true)
    if (pendingIntent != null) builder.setContentIntent(pendingIntent)
    manager.notify(id.hashCode(), builder.build())
  }

  override fun onDestroy() {
    callback?.let(client::removeLocationUpdates)
    executor.shutdownNow()
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  companion object {
    const val ACTION_START = "com.love_alarm_app.PROXIMITY_START"
    const val ACTION_STOP = "com.love_alarm_app.PROXIMITY_STOP"
    const val EXTRA_API_URL = "apiUrl"
    const val EXTRA_TOKEN = "token"
    private const val PREFS = "amorvi_proximity"
    private const val CHANNEL_ID = "amorvi_proximity"
    private const val ALARM_CHANNEL_ID = "amorvi_nearby_alarms"
    private const val NOTIFICATION_ID = 7821
    private const val TAG = "AmorviProximity"
  }
}
