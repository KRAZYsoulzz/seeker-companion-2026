package com.seekercompanion.scopeoverlay

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList

enum class ElevationType(val id: String, val title: String, val shortCode: String) {
    FRONT("front", "Front", "F"),
    RIGHT("right", "Right", "R"),
    BACK("back", "Back", "B"),
    LEFT("left", "Left", "L");

    companion object {
        fun fromId(id: String): ElevationType =
            entries.firstOrNull { it.id.equals(id, ignoreCase = true) } ?: FRONT
    }
}

data class ScopeDamageItem(
    val id: String = UUID.randomUUID().toString(),
    val text: String,
    val timestamp: Long = System.currentTimeMillis()
)

class ScopeRepository private constructor(context: Context) {

    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private val data = mapOf<ElevationType, MutableList<ScopeDamageItem>>(
        ElevationType.FRONT to CopyOnWriteArrayList(),
        ElevationType.RIGHT to CopyOnWriteArrayList(),
        ElevationType.BACK to CopyOnWriteArrayList(),
        ElevationType.LEFT to CopyOnWriteArrayList()
    )

    private val listeners = CopyOnWriteArrayList<() -> Unit>()

    init {
        loadFromPrefs()
    }

    fun addListener(listener: () -> Unit) {
        listeners.add(listener)
    }

    fun removeListener(listener: () -> Unit) {
        listeners.remove(listener)
    }

    private fun notifyChanged(save: Boolean = true) {
        if (save) saveToPrefs()
        for (listener in listeners) {
            try {
                listener()
            } catch (_: Exception) {}
        }
    }

    fun getItems(type: ElevationType): List<ScopeDamageItem> =
        data[type]?.toList() ?: emptyList()

    fun getTotalCount(): Int = data.values.sumOf { it.size }

    fun getCount(type: ElevationType): Int = data[type]?.size ?: 0

    fun addItem(type: ElevationType, text: String) {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return
        data[type]?.add(ScopeDamageItem(text = trimmed))
        notifyChanged()
    }

    fun addItems(type: ElevationType, items: List<String>) {
        val valid = items.map { it.trim() }.filter { it.isNotEmpty() }
        if (valid.isEmpty()) return
        valid.forEach { data[type]?.add(ScopeDamageItem(text = it)) }
        notifyChanged()
    }

    fun removeItem(type: ElevationType, id: String) {
        data[type]?.removeAll { it.id == id }
        notifyChanged()
    }

    fun updateItem(type: ElevationType, id: String, newText: String) {
        val trimmed = newText.trim()
        if (trimmed.isEmpty()) return
        val list = data[type] ?: return
        val index = list.indexOfFirst { it.id == id }
        if (index != -1) {
            list[index] = list[index].copy(text = trimmed)
            notifyChanged()
        }
    }

    fun clearAll() {
        data.values.forEach { it.clear() }
        notifyChanged()
    }

    fun formatElevationText(type: ElevationType): String {
        val items = getItems(type)
        if (items.isEmpty()) return ""
        return items.joinToString("\n") { it.text }
    }

    fun formatAllText(): String {
        val sb = StringBuilder()
        val order = listOf(ElevationType.FRONT, ElevationType.RIGHT, ElevationType.BACK, ElevationType.LEFT)
        for (type in order) {
            val items = getItems(type)
            sb.append(type.title).append(":\n")
            if (items.isEmpty()) {
                sb.append("  (None)\n")
            } else {
                for (item in items) {
                    sb.append("  • ").append(item.text.replace("\n", "\n    ")).append("\n")
                }
            }
            sb.append("\n")
        }
        return sb.toString().trimEnd()
    }

    fun toJsonString(): String {
        val root = JSONObject()
        for ((type, items) in data) {
            val array = JSONArray()
            for (item in items) {
                val obj = JSONObject()
                obj.put("id", item.id)
                obj.put("text", item.text)
                obj.put("timestamp", item.timestamp)
                array.put(obj)
            }
            root.put(type.id, array)
        }
        return root.toString()
    }

    fun replaceFromJson(jsonStr: String, notify: Boolean = true) {
        try {
            val root = JSONObject(jsonStr)
            for (type in ElevationType.entries) {
                val array = root.optJSONArray(type.id) ?: JSONArray()
                val list = mutableListOf<ScopeDamageItem>()
                for (i in 0 until array.length()) {
                    val obj = array.optJSONObject(i) ?: continue
                    val id = obj.optString("id", UUID.randomUUID().toString())
                    val text = obj.optString("text", "")
                    val ts = obj.optLong("timestamp", obj.optLong("ts", System.currentTimeMillis()))
                    if (text.isNotBlank()) {
                        list.add(ScopeDamageItem(id = id, text = text, timestamp = ts))
                    }
                }
                data[type]?.clear()
                data[type]?.addAll(list)
            }
            saveToPrefs()
            if (notify) {
                notifyChanged(save = false)
            }
        } catch (_: Exception) {}
    }

    private fun saveToPrefs() {
        prefs.edit().putString(KEY_DATA, toJsonString()).apply()
    }

    private fun loadFromPrefs() {
        val jsonStr = prefs.getString(KEY_DATA, null) ?: return
        replaceFromJson(jsonStr, notify = false)
    }

    companion object {
        private const val PREFS_NAME = "seeker_scope_overlay_prefs"
        private const val KEY_DATA = "scope_elevations_json"

        @Volatile
        private var INSTANCE: ScopeRepository? = null

        fun getInstance(context: Context): ScopeRepository {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: ScopeRepository(context.applicationContext).also { INSTANCE = it }
            }
        }
    }
}
