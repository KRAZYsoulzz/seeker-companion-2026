package com.seekercompanion.scopeoverlay

import java.util.Locale

object DamageSpeechParser {

    private val NUMBER_WORDS = mapOf(
        "zero" to 0, "one" to 1, "two" to 2, "three" to 3, "four" to 4,
        "five" to 5, "six" to 6, "seven" to 7, "eight" to 8, "nine" to 9,
        "ten" to 10, "eleven" to 11, "twelve" to 12, "thirteen" to 13,
        "fourteen" to 14, "fifteen" to 15, "sixteen" to 16, "seventeen" to 17,
        "eighteen" to 18, "nineteen" to 19, "twenty" to 20, "thirty" to 30,
        "forty" to 40, "fifty" to 50, "sixty" to 60, "seventy" to 70,
        "eighty" to 80, "ninety" to 90, "hundred" to 100,
        "couple" to 2, "dozen" to 12
    )

    private val KNOWN_ACRONYMS = setOf("SQFT", "LF", "SF", "FT", "IN", "SQ", "SQYD", "SY")

    private const val UNIT_PATTERN_STR = """(?:square\s*feet|square\s*foot|sq\.?\s*feet|sq\.?\s*foot|sq\.?\s*ft\.?|sqft|s\s*f|sf|linear\s*feet|linear\s*foot|lin\.?\s*feet|lin\.?\s*foot|lin\.?\s*ft\.?|linft|l\s*f|lf|el\s*eff|feet|foot|ft\.?|square\s*yards?|sq\.?\s*yds?\.?|sqyd|s\s*y|sy|roofing\s*squares?|squares?|sq\.?|inches|inch|in\.?)"""

    private val COMMON_PLURALS = mapOf(
        "downspouts" to "downspout",
        "screens" to "screen",
        "window screens" to "window screen",
        "window beads" to "window bead",
        "shutters" to "shutter",
        "vents" to "vent",
        "pipes" to "pipe",
        "fascias" to "fascia",
        "lights" to "light",
        "fixtures" to "fixture",
        "windows" to "window",
        "doors" to "door",
        "gutters" to "gutter",
        "shingles" to "shingle",
        "tiles" to "tile",
        "panels" to "panel",
        "wraps" to "wrap",
        "window wraps" to "window wrap",
        "aprons" to "apron",
        "gutter aprons" to "gutter apron",
        "guards" to "guard",
        "gutter guards" to "gutter guard",
        "flashings" to "flashing",
        "cracks" to "crack",
        "dents" to "dent",
        "gutter dents" to "gutter dent",
        "punctures" to "puncture",
        "scratches" to "scratch",
        "tears" to "tear",
        "holes" to "hole",
        "fences" to "fence",
        "ridges" to "ridge",
        "valleys" to "valley",
        "caps" to "cap",
        "ridge caps" to "ridge cap",
        "soffits" to "soffit",
        "posts" to "post",
        "chimneys" to "chimney",
        "louvers" to "louver"
    )

    private val NUMBER_REGEX_STR = """(?:\d+(?:\.\d+)?|\d+\s*(?:1\/2|1\/4|3\/4)|${NUMBER_WORDS.keys.joinToString("|")}(?:[\s\-]+(?:${NUMBER_WORDS.keys.joinToString("|")}))*(?:\s+and\s+a\s+half)?)"""

    fun parse(spokenText: String): List<String> {
        val trimmed = spokenText.trim()
        if (trimmed.isEmpty()) return emptyList()
        return splitMultiItemUtterance(trimmed)
            .map { formatSingleLine(it) }
            .filter { it.isNotBlank() }
    }

    fun formatSingleUtterance(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return ""
        return trimmed.lines()
            .map { formatSingleLine(it) }
            .filter { it.isNotBlank() }
            .joinToString("\n")
    }

    fun splitMultiItemUtterance(input: String): List<String> {
        val lines = input.lines().map { it.trim() }.filter { it.isNotEmpty() }
        val result = mutableListOf<String>()

        for (rawLine in lines) {
            var line = rawLine.replace(Regex(""",\s*(?=(?:times?|qty|quantity|count|[x*×])\s*($NUMBER_REGEX_STR)\b)""", RegexOption.IGNORE_CASE), " ")
            line = line.replace(Regex(""",\s*(?=($NUMBER_REGEX_STR)\s*$)""", RegexOption.IGNORE_CASE), " ")
            line = line.replace(Regex(""",\s*(?=($NUMBER_REGEX_STR)\s*($UNIT_PATTERN_STR)\s*$)""", RegexOption.IGNORE_CASE), " ")

            if (line.contains(',') || line.contains(';')) {
                val segments = line.split(Regex("""[,;]+(?:\s+and\s+|\s+)?""", RegexOption.IGNORE_CASE))
                for (seg in segments) {
                    val s = seg.trim().replace(Regex("""^(?:and|plus|also)\s+""", RegexOption.IGNORE_CASE), "").trim()
                    if (s.isNotEmpty()) result.add(s)
                }
            } else {
                val andSplitPattern = Regex("""\s+(?:and|plus|then)\s+""", RegexOption.IGNORE_CASE)
                if (andSplitPattern.containsMatchIn(line)) {
                    val parts = line.split(andSplitPattern).map { it.trim() }.filter { it.isNotEmpty() }
                    if (parts.size >= 2 && parts.any { hasQuantityOrUnit(it) }) {
                        result.addAll(parts)
                    } else {
                        result.add(line)
                    }
                } else {
                    result.add(line)
                }
            }
        }
        return if (result.isNotEmpty()) result else listOf(input)
    }

    private fun hasQuantityOrUnit(segment: String): Boolean {
        val s = segment.trim()
        if (s.isEmpty()) return false
        if (s.matches(Regex("""^($NUMBER_REGEX_STR)\b.*""", RegexOption.IGNORE_CASE))) return true
        if (s.matches(Regex(""".*?\b($NUMBER_REGEX_STR)$""", RegexOption.IGNORE_CASE))) return true
        if (Regex("""\b$UNIT_PATTERN_STR\b""", RegexOption.IGNORE_CASE).containsMatchIn(s)) return true
        if (s.contains(Regex("""\b(?:times?|[x*×]\d+|\d+[x*×])\b""", RegexOption.IGNORE_CASE))) return true
        return false
    }

    private fun formatSingleLine(line: String): String {
        var text = line.trim().replace(Regex("^[-*•\\s]+"), "").trim()
        if (text.isEmpty()) return ""
        text = stripConversationalFillers(text)
        text = normalizeDimensions(text)
        return extractAndApplyQuantity(text)
    }

    private fun stripConversationalFillers(raw: String): String {
        return raw.replace(
            Regex("""^(?:(?:please\s+)?(?:add|we\s+have|i\s+have|there\s+(?:is|are)|i\s+see|got|approx\.?|approximately|about)\s+)+""", RegexOption.IGNORE_CASE),
            ""
        ).trim()
    }

    fun normalizeDimensions(text: String): String {
        val unitInDim = Regex("""\b(\d+)\s*(?:inches|inch|in\.?)\s*(?:by|\*|\s+x\s+)\s*(\d+)(?:\s*(?:inches|inch|in\.?))?\b""", RegexOption.IGNORE_CASE)
        val pass0 = unitInDim.replace(text) { "${it.groupValues[1]} by ${it.groupValues[2]}" }
        val dim2d = Regex("""\b(\d+)\s*(?:by|\*|\s+x\s+)\s*(\d+)\b""", RegexOption.IGNORE_CASE)
        val pass1 = dim2d.replace(pass0) { "${it.groupValues[1]}x${it.groupValues[2]}" }
        val dim3d = Regex("""\b(\d+x\d+)\s*(?:by|\*|\s+x\s+)\s*(\d+)\b""", RegexOption.IGNORE_CASE)
        return dim3d.replace(pass1) { "${it.groupValues[1]}x${it.groupValues[2]}" }
    }

    private fun extractAndApplyQuantity(rawText: String): String {
        val clean = rawText.trim()

        val suffixPattern = Regex("""^(.*?)(?:[\s,;\-]+|(?<=[a-zA-Z0-9]))(?:times?|qty|quantity|count|[x*×])\s*($NUMBER_REGEX_STR)$""", RegexOption.IGNORE_CASE)
        suffixPattern.matchEntire(clean)?.let { m ->
            val item = m.groupValues[1].trim().trimEnd(',', '.', ';', '-', '*', 'x', 'X', ' ')
            val count = parseNumber(m.groupValues[2].trim())
            if (item.isNotEmpty() && count != null && count > 0) {
                return "${formatUnitOrBase(item)} x$count"
            }
        }

        val leadingTimePattern = Regex("""^(?:(?:times?|qty|quantity|count|[x*×])\s*($NUMBER_REGEX_STR)|($NUMBER_REGEX_STR)\s*[x*×])\s+(.+)$""", RegexOption.IGNORE_CASE)
        leadingTimePattern.matchEntire(clean)?.let { m ->
            val countStr = (m.groupValues[1].ifEmpty { m.groupValues[2] }).trim()
            val rest = m.groupValues[3].trim()
            val count = parseNumber(countStr)
            if (count != null && count > 0 && rest.isNotEmpty()) {
                return "${formatUnitOrBase(rest)} x$count"
            }
        }

        tryFormatUnitPattern(clean)?.let { return it }

        val leadingCountPattern = Regex("""^($NUMBER_REGEX_STR)\s+(.+)$""", RegexOption.IGNORE_CASE)
        leadingCountPattern.matchEntire(clean)?.let { m ->
            val countStr = m.groupValues[1].trim()
            val rest = m.groupValues[2].trim()
            if (!countStr.contains("x", ignoreCase = true)) {
                val count = parseNumber(countStr)
                if (count != null && count in 1..99 && rest.isNotEmpty()) {
                    return "${toTitleCase(normalizePlural(rest))} x$count"
                }
            }
        }

        val suffixCountPattern = Regex("""^(.*?)(?:[\s,;\-]+)($NUMBER_REGEX_STR)$""", RegexOption.IGNORE_CASE)
        suffixCountPattern.matchEntire(clean)?.let { m ->
            val item = m.groupValues[1].trim().trimEnd(',', '.', ';', '-', ' ')
            val countStr = m.groupValues[2].trim()
            if (item.isNotEmpty() && !item.matches(Regex("""\d+x\d+.*"""))) {
                val count = parseNumber(countStr)
                if (count != null && count in 1..99) {
                    val formattedItem = formatUnitOrBase(item)
                    return "${toTitleCase(normalizePlural(formattedItem))} x$count"
                }
            }
        }

        val embeddedPattern = Regex("""^(.*?)\s+(?:times?|[x*×])\s*($NUMBER_REGEX_STR)\s+(.+)$""", RegexOption.IGNORE_CASE)
        embeddedPattern.matchEntire(clean)?.let { m ->
            val prefix = m.groupValues[1].trim().trimEnd(',', '.', ';', '-', ' ')
            val count = parseNumber(m.groupValues[2].trim())
            val suffix = m.groupValues[3].trim()
            if (count != null && count > 0) {
                val combined = "$prefix $suffix".trim()
                return "${toTitleCase(normalizePlural(combined))} x$count"
            }
        }

        return toTitleCase(clean)
    }

    private fun formatUnitOrBase(item: String): String =
        tryFormatUnitPattern(item) ?: toTitleCase(normalizePlural(item))

    private fun tryFormatUnitPattern(text: String): String? {
        val leadingUnitPattern = Regex("""^($NUMBER_REGEX_STR)\s*($UNIT_PATTERN_STR)(?:[,\-:\s]+(.*))?$""", RegexOption.IGNORE_CASE)
        leadingUnitPattern.matchEntire(text)?.let { m ->
            val parsedCount = parseQuantityString(m.groupValues[1].trim())
            val unit = resolveUnit(m.groupValues[2].trim())
            val rawRest = m.groupValues[3].trim()
            if (parsedCount != null && unit != null) {
                val rest = rawRest.replace(Regex("""^(?:of|in)\s+""", RegexOption.IGNORE_CASE), "").trim()
                return if (rest.isNotEmpty()) "$parsedCount $unit ${toTitleCase(normalizePlural(rest))}" else "$parsedCount $unit"
            }
        }

        val trailingUnitPattern = Regex("""^(.+?)(?:[\s,;\-]+)($NUMBER_REGEX_STR)\s*($UNIT_PATTERN_STR)$""", RegexOption.IGNORE_CASE)
        trailingUnitPattern.matchEntire(text)?.let { m ->
            val rest = m.groupValues[1].trim().trimEnd(',', '.', ';', '-', ' ')
            val parsedCount = parseQuantityString(m.groupValues[2].trim())
            val unit = resolveUnit(m.groupValues[3].trim())
            if (parsedCount != null && unit != null && rest.isNotEmpty()) {
                val cleanedRest = rest.replace(Regex("""^(?:of|in)\s+""", RegexOption.IGNORE_CASE), "").trim()
                return "$parsedCount $unit ${toTitleCase(normalizePlural(cleanedRest))}"
            }
        }
        return null
    }

    private fun resolveUnit(unitStr: String): String? {
        val lower = unitStr.lowercase(Locale.ROOT).trim()
        return when {
            lower.matches(Regex("""^(?:square\s*feet|square\s*foot|sq\.?\s*feet|sq\.?\s*foot|sq\.?\s*ft\.?|sqft|s\s*f|sf)$""")) -> "SQFT"
            lower.matches(Regex("""^(?:linear\s*feet|linear\s*foot|lin\.?\s*feet|lin\.?\s*foot|lin\.?\s*ft\.?|linft|l\s*f|lf|el\s*eff)$""")) -> "LF"
            lower.matches(Regex("""^(?:feet|foot|ft\.?)$""")) -> "FT"
            lower.matches(Regex("""^(?:square\s*yards?|sq\.?\s*yds?\.?|sqyd|s\s*y|sy)$""")) -> "SQYD"
            lower.matches(Regex("""^(?:roofing\s*squares?|squares?|sq\.?)$""")) -> "SQ"
            lower.matches(Regex("""^(?:inches|inch|in\.?)$""")) -> "IN"
            else -> null
        }
    }

    private fun parseQuantityString(str: String): String? {
        val clean = str.trim().lowercase(Locale.ROOT)
        clean.toIntOrNull()?.let { return it.toString() }
        clean.toDoubleOrNull()?.let {
            return if (it % 1.0 == 0.0) it.toInt().toString() else it.toString()
        }
        val halfMatch = Regex("""^(?:(\d+)\s+and\s+a\s+half|(\d+)\s*1\/2)$""").matchEntire(clean)
        if (halfMatch != null) {
            val base = (halfMatch.groupValues[1].ifEmpty { halfMatch.groupValues[2] }).toIntOrNull() ?: 0
            return "${base}.5"
        }
        if (clean == "half" || clean == "1/2" || clean == "a half") return "0.5"
        return parseNumber(clean)?.toString()
    }

    private fun parseNumber(str: String): Int? {
        val clean = str.trim().lowercase(Locale.ROOT)
        clean.toIntOrNull()?.let { return it }
        val parts = clean.split(Regex("""[\s\-]+""")).filter { it.isNotBlank() }
        if (parts.isEmpty()) return null
        var current = 0
        for (part in parts) {
            val n = NUMBER_WORDS[part] ?: return null
            current = if (n == 100) (if (current == 0) 100 else current * 100) else current + n
        }
        return if (current > 0) current else null
    }

    private fun normalizePlural(name: String): String {
        val lower = name.lowercase(Locale.ROOT).trim()
        COMMON_PLURALS[lower]?.let { return it }
        val dropOne = listOf(
            "screens", "beads", "doors", "windows", "spouts", "gutters",
            "tiles", "panels", "shingles", "dents", "cracks", "punctures",
            "valleys", "ridges", "guards", "aprons"
        )
        for (s in dropOne) {
            if (lower.endsWith(s)) return name.substring(0, name.length - 1)
        }
        val dropTwo = listOf("scratches", "flashes", "splashes", "boxes")
        for (s in dropTwo) {
            if (lower.endsWith(s)) return name.substring(0, name.length - 2)
        }
        return name
    }

    fun toTitleCase(input: String): String {
        if (input.isEmpty()) return ""
        return input.lines().joinToString("\n") { line ->
            line.split(" ").filter { it.isNotBlank() }.joinToString(" ") { word ->
                val cleanWord = word.trim()
                val lower = cleanWord.lowercase(Locale.ROOT)
                val upper = cleanWord.uppercase(Locale.ROOT)
                when {
                    lower.matches(Regex("""\d+x\d+(?:x\d+)?""")) -> lower
                    lower.matches(Regex("""[x*×]\d+""")) -> "x" + lower.substring(1)
                    upper in KNOWN_ACRONYMS -> upper
                    lower in setOf("and", "or", "of", "on", "in", "to", "for", "with") -> lower
                    else -> {
                        val sanitized = cleanWord.replace("*", "")
                        if (sanitized.isEmpty()) "" else sanitized.replaceFirstChar {
                            if (it.isLowerCase()) it.titlecase(Locale.ROOT) else it.toString()
                        }
                    }
                }
            }.replace(Regex("""[ \t]+"""), " ").trim()
        }
    }
}
