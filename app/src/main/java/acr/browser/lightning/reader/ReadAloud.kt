package acr.browser.lightning.reader

import android.app.Application
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.Locale
import javax.inject.Inject

/**
 * Reads web page text out loud using the device's text to speech engine.
 */
class ReadAloud @Inject constructor(
    private val application: Application,
) {

    private var textToSpeech: TextToSpeech? = null
    private var isReady = false
    private var pendingChunks: List<String>? = null
    private var lastUtteranceId: String? = null

    private val speakingStateFlow = MutableStateFlow(false)

    /**
     * Emits true while the page is being read out loud, false otherwise.
     */
    val isSpeaking: StateFlow<Boolean> = speakingStateFlow.asStateFlow()

    /**
     * Start reading the [text] out loud, replacing anything that is currently being read.
     */
    fun speak(text: String) {
        val chunks = text.toChunks()
        if (chunks.isEmpty()) {
            return
        }
        speakingStateFlow.value = true
        val engine = textToSpeech
        if (engine != null && isReady) {
            enqueue(engine, chunks)
        } else {
            pendingChunks = chunks
            if (engine == null) {
                textToSpeech = TextToSpeech(application) { status -> onInitialized(status) }
            }
        }
    }

    /**
     * Stop reading out loud.
     */
    fun stop() {
        pendingChunks = null
        lastUtteranceId = null
        textToSpeech?.stop()
        speakingStateFlow.value = false
    }

    /**
     * Release the text to speech engine.
     */
    fun shutdown() {
        stop()
        textToSpeech?.shutdown()
        textToSpeech = null
        isReady = false
    }

    private fun onInitialized(status: Int) {
        val engine = textToSpeech
        if (status != TextToSpeech.SUCCESS || engine == null) {
            pendingChunks = null
            speakingStateFlow.value = false
            textToSpeech?.shutdown()
            textToSpeech = null
            return
        }
        isReady = true
        val locale = Locale.getDefault()
        if (engine.isLanguageAvailable(locale) >= TextToSpeech.LANG_AVAILABLE) {
            engine.setLanguage(locale)
        }
        engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) = Unit

            override fun onDone(utteranceId: String?) {
                if (utteranceId != null && utteranceId == lastUtteranceId) {
                    speakingStateFlow.value = false
                }
            }

            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
                speakingStateFlow.value = false
            }
        })
        pendingChunks?.let { enqueue(engine, it) }
        pendingChunks = null
    }

    private fun enqueue(engine: TextToSpeech, chunks: List<String>) {
        engine.stop()
        val prefix = System.currentTimeMillis().toString()
        lastUtteranceId = "$prefix-${chunks.lastIndex}"
        chunks.forEachIndexed { index, chunk ->
            engine.speak(chunk, TextToSpeech.QUEUE_ADD, null, "$prefix-$index")
        }
    }

    private fun String.toChunks(): List<String> {
        val maxLength = minOf(MAX_CHUNK_LENGTH, TextToSpeech.getMaxSpeechInputLength() - 1)
        val chunks = mutableListOf<String>()
        val current = StringBuilder()
        split(SENTENCE_BOUNDARY)
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .forEach { sentence ->
                sentence.chunked(maxLength).forEach { part ->
                    if (current.length + part.length + 1 > maxLength) {
                        chunks.add(current.toString())
                        current.setLength(0)
                    }
                    if (current.isNotEmpty()) {
                        current.append(' ')
                    }
                    current.append(part)
                }
            }
        if (current.isNotEmpty()) {
            chunks.add(current.toString())
        }
        return chunks
    }

    private companion object {
        const val MAX_CHUNK_LENGTH = 1000
        val SENTENCE_BOUNDARY = Regex("(?<=[.!?\\n])\\s+")
    }
}
