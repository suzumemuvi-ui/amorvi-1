package com.love_alarm_app

import android.media.MediaPlayer
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class ChatNotificationSoundModule(
  reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {
  private var player: MediaPlayer? = null

  override fun getName() = "ChatNotificationSound"

  @ReactMethod
  fun play() {
    reactApplicationContext.runOnUiQueueThread {
      player?.release()
      player = MediaPlayer.create(reactApplicationContext, R.raw.chat_message)?.apply {
        setOnCompletionListener { completed ->
          completed.release()
          if (player === completed) player = null
        }
        start()
      }
    }
  }
}
