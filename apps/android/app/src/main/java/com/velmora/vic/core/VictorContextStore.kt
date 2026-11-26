package com.velmora.vic.core

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

object VictorContextStore {
    private val _screenText = MutableStateFlow("")
    val screenText: StateFlow<String> = _screenText.asStateFlow()

    private val _appPackage = MutableStateFlow("")
    val appPackage: StateFlow<String> = _appPackage.asStateFlow()

    private val _recentActions = MutableStateFlow<List<String>>(emptyList())
    val recentActions: StateFlow<List<String>> = _recentActions.asStateFlow()

    fun updateScreenContext(text: String, packageName: String? = null) {
        _screenText.value = text
        if (!packageName.isNullOrBlank()) {
            _appPackage.value = packageName
        }
    }

    fun recordAction(action: String) {
        val current = _recentActions.value.toMutableList()
        current.add(0, action)
        if (current.size > 10) {
            _recentActions.value = current.take(10)
        } else {
            _recentActions.value = current
        }
    }

    fun getCurrentContextPrompt(): String? {
        val text = _screenText.value.trim()
        val pkg = _appPackage.value.trim()
        if (text.isEmpty() && pkg.isEmpty()) return null
        return buildString {
            if (pkg.isNotEmpty()) append("[CURRENT APP: $pkg]\n")
            if (text.isNotEmpty()) append("[SCREEN CONTEXT: $text]\n")
        }
    }
}
