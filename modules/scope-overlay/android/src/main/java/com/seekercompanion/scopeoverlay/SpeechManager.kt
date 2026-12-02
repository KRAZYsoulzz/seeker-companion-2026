package com.seekercompanion.scopeoverlay

import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Log
import java.util.Locale

class SpeechManager(private val context: Context) {

    private val tag = "ScopeSpeechManager"

    interface Listener {
        fun onListeningStarted(elevation: ElevationType)
        fun onPartialResult(elevation: ElevationType, partialText: String)
        fun onResults(elevation: ElevationType, parsedItems: List<String>)
        fun onError(elevation: ElevationType, errorMsg: String)
        fun onListeningEnded(elevation: ElevationType)
    }

    private var speechRecognizer: SpeechRecognizer? = null
    private var currentElevation: ElevationType? = null
    private var isButtonPressed = false
    private var latestTranscript: String = ""
    private var hasDeliveredResults = false
    private var listener: Listener? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

    private val vibrator: Vibrator? by lazy {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                vm?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
        } catch (_: Exception) {
            null
        }
    }

    init {
        mainHandler.post { ensureRecognizer() }
    }

    fun setListener(listener: Listener?) {
        this.listener = listener
    }

    fun startListening(elevation: ElevationType) {
        mainHandler.post {
            try {
                currentElevation = elevation
                isButtonPressed = true
                latestTranscript = ""
                hasDeliveredResults = false

                muteAudioCues()
                vibrate(30)
                ensureRecognizer()

                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
                    putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
                    putExtra("android.speech.extra.DICTATION_MODE", true)
                    putExtra("android.speech.extras.SPEECH_INPUT_MINIMUM_LENGTH_MILLIS", 10000L)
                    putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 15000L)
                    putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 15000L)
                }

                speechRecognizer?.startListening(intent)
                listener?.onListeningStarted(elevation)
            } catch (e: Throwable) {
                Log.e(tag, "Error starting speech listener", e)
                isButtonPressed = false
                unmuteAudioCues()
                listener?.onError(elevation, e.localizedMessage ?: "Voice error")
                listener?.onListeningEnded(elevation)
            }
        }
    }

    fun stopListening() {
        mainHandler.post {
            if (!isButtonPressed) return@post
            isButtonPressed = false
            val elevation = currentElevation ?: ElevationType.FRONT

            vibrate(20)
            try {
                speechRecognizer?.stopListening()
            } catch (e: Throwable) {
                Log.e(tag, "Error stopping speech listener", e)
            }

            mainHandler.postDelayed({ unmuteAudioCues() }, 600)
            mainHandler.postDelayed({ commitResultsIfNeeded(elevation) }, 300)
        }
    }

    private fun commitResultsIfNeeded(elevation: ElevationType) {
        if (!hasDeliveredResults && latestTranscript.isNotBlank()) {
            hasDeliveredResults = true
            val parsed = DamageSpeechParser.parse(latestTranscript)
            listener?.onResults(elevation, parsed)
            listener?.onListeningEnded(elevation)
        } else if (!hasDeliveredResults) {
            listener?.onListeningEnded(elevation)
        }
    }

    fun destroy() {
        mainHandler.post {
            isButtonPressed = false
            unmuteAudioCues()
            try {
                speechRecognizer?.destroy()
            } catch (_: Throwable) {}
            speechRecognizer = null
            listener = null
        }
    }

    private fun ensureRecognizer() {
        if (speechRecognizer != null) return
        try {
            speechRecognizer = SpeechRecognizer.createSpeechRecognizer(context).apply {
                setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}

                    override fun onEndOfSpeech() {
                        if (!isButtonPressed) {
                            currentElevation?.let { listener?.onListeningEnded(it) }
                        }
                    }

                    override fun onError(error: Int) {
                        val errorElevation = currentElevation ?: ElevationType.FRONT
                        if (!isButtonPressed && latestTranscript.isNotBlank()) {
                            commitResultsIfNeeded(errorElevation)
                            return
                        }
                        if (!isButtonPressed) {
                            if (error != SpeechRecognizer.ERROR_CLIENT && error != SpeechRecognizer.ERROR_NO_MATCH) {
                                listener?.onError(errorElevation, getErrorMessage(error))
                            }
                            listener?.onListeningEnded(errorElevation)
                        }
                    }

                    override fun onResults(results: Bundle?) {
                        val targetElevation = currentElevation ?: ElevationType.FRONT
                        val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val text = matches?.firstOrNull() ?: latestTranscript
                        if (text.isNotBlank()) {
                            latestTranscript = text
                            hasDeliveredResults = true
                            val parsed = DamageSpeechParser.parse(text)
                            listener?.onResults(targetElevation, parsed)
                        } else if (!isButtonPressed) {
                            listener?.onError(targetElevation, "No speech heard")
                        }
                        listener?.onListeningEnded(targetElevation)
                    }

                    override fun onPartialResults(partialResults: Bundle?) {
                        val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val text = matches?.firstOrNull() ?: ""
                        if (text.isNotBlank()) {
                            latestTranscript = text
                            currentElevation?.let { listener?.onPartialResult(it, text) }
                        }
                    }

                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })
            }
        } catch (e: Throwable) {
            Log.e(tag, "Could not initialize SpeechRecognizer", e)
        }
    }

    private fun muteAudioCues() {
        try {
            audioManager?.adjustStreamVolume(AudioManager.STREAM_NOTIFICATION, AudioManager.ADJUST_MUTE, 0)
            audioManager?.adjustStreamVolume(AudioManager.STREAM_ALARM, AudioManager.ADJUST_MUTE, 0)
            audioManager?.adjustStreamVolume(AudioManager.STREAM_SYSTEM, AudioManager.ADJUST_MUTE, 0)
            audioManager?.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_MUTE, 0)
        } catch (_: Throwable) {}
    }

    private fun unmuteAudioCues() {
        try {
            audioManager?.adjustStreamVolume(AudioManager.STREAM_NOTIFICATION, AudioManager.ADJUST_UNMUTE, 0)
            audioManager?.adjustStreamVolume(AudioManager.STREAM_ALARM, AudioManager.ADJUST_UNMUTE, 0)
            audioManager?.adjustStreamVolume(AudioManager.STREAM_SYSTEM, AudioManager.ADJUST_UNMUTE, 0)
            audioManager?.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0)
        } catch (_: Throwable) {}
    }

    private fun vibrate(millis: Long) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator?.vibrate(VibrationEffect.createOneShot(millis, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vibrator?.vibrate(millis)
            }
        } catch (_: Exception) {}
    }

    private fun getErrorMessage(errorCode: Int): String = when (errorCode) {
        SpeechRecognizer.ERROR_AUDIO -> "Audio error"
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Missing Mic Permission"
        SpeechRecognizer.ERROR_NETWORK -> "Network issue"
        SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Network timeout"
        SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech heard"
        SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "Mic busy"
        SpeechRecognizer.ERROR_SERVER -> "Server error"
        else -> "Speech finished"
    }
}
