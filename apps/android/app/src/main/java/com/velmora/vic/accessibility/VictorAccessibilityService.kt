package com.velmora.vic.accessibility

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import com.velmora.vic.core.VictorContextStore

class VictorAccessibilityService : AccessibilityService() {

    companion object {
        var instance: VictorAccessibilityService? = null
            private set
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        VictorContextStore.init(this)
        instance = this
    }

    override fun onDestroy() {
        super.onDestroy()
        if (instance == this) {
            instance = null
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return

        when (event.eventType) {
            AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED,
            AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED -> {
                val rootNode = rootInActiveWindow ?: return
                val packageName = event.packageName?.toString() ?: rootNode.packageName?.toString()
                // Ignore Victor's own overlay updates so we don't overwrite the underlying app context
                if (packageName == applicationContext.packageName) return

                if (!VictorContextStore.shouldCapturePackage(packageName)) {
                    return
                }

                val textBuilder = StringBuilder()
                extractNodeText(rootNode, textBuilder, maxDepth = 6)
                val fullText = textBuilder.toString().trim()
                if (fullText.isNotEmpty()) {
                    VictorContextStore.updateScreenContext(fullText.take(2000), packageName)
                }
            }
            AccessibilityEvent.TYPE_VIEW_CLICKED -> {
                val pkg = event.packageName?.toString()
                if (event.isPassword || !VictorContextStore.shouldCapturePackage(pkg)) return
                val text = event.text?.joinToString(" ") ?: ""
                if (text.isNotBlank()) {
                    VictorContextStore.recordAction("Observed tap in ${pkg ?: "app"}")
                }
            }
        }
    }

    override fun onInterrupt() {
        // Accessibility service interrupted
    }

    private fun extractNodeText(node: AccessibilityNodeInfo?, sb: StringBuilder, maxDepth: Int, currentDepth: Int = 0) {
        if (node == null || currentDepth > maxDepth || sb.length > 2500) return

        // Strictly never capture password / PIN / sensitive masked fields
        if (node.isPassword) return
        val inputType = node.inputType
        val isPasswordInput = (inputType and android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD) == android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD ||
            (inputType and android.text.InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD) == android.text.InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD ||
            (inputType and android.text.InputType.TYPE_NUMBER_VARIATION_PASSWORD) == android.text.InputType.TYPE_NUMBER_VARIATION_PASSWORD
        if (isPasswordInput) return

        val text = node.text?.toString()?.trim()
        val desc = node.contentDescription?.toString()?.trim()

        if (!text.isNullOrEmpty()) {
            sb.append(text).append(" ")
        } else if (!desc.isNullOrEmpty()) {
            sb.append(desc).append(" ")
        }

        for (i in 0 until node.childCount) {
            val child = node.getChild(i)
            extractNodeText(child, sb, maxDepth, currentDepth + 1)
        }
    }

    fun findAndClickButton(targetText: String): Boolean {
        val root = rootInActiveWindow ?: return false
        val nodes = root.findAccessibilityNodeInfosByText(targetText)
        for (node in nodes) {
            if (node.isClickable) {
                return node.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            }
            var parent = node.parent
            while (parent != null) {
                if (parent.isClickable) {
                    return parent.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                }
                parent = parent.parent
            }
        }
        return false
    }

    fun findAndTypeInField(text: String): Boolean {
        val root = rootInActiveWindow ?: return false
        val focused = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
        if (focused != null && focused.isEditable) {
            val args = Bundle().apply {
                putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
            }
            return focused.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
        }
        return false
    }

    fun goHome(): Boolean = performGlobalAction(GLOBAL_ACTION_HOME)
    fun goBack(): Boolean = performGlobalAction(GLOBAL_ACTION_BACK)
    fun openRecents(): Boolean = performGlobalAction(GLOBAL_ACTION_RECENTS)

    fun sendWhatsAppMessage(phoneNumber: String, message: String): Boolean {
        return try {
            val cleanNumber = phoneNumber.replace(Regex("[^0-9+]"), "")
            val intent = Intent(Intent.ACTION_VIEW).apply {
                data = Uri.parse("https://api.whatsapp.com/send?phone=$cleanNumber&text=${Uri.encode(message)}")
                flags = Intent.FLAG_ACTIVITY_NEW_TASK
            }
            if (intent.resolveActivity(packageManager) == null) {
                VictorContextStore.recordAction("WhatsApp not installed or cannot handle URI")
                false
            } else {
                startActivity(intent)
                VictorContextStore.recordAction("Opened WhatsApp composer for $phoneNumber")
                true
            }
        } catch (e: Exception) {
            VictorContextStore.recordAction("Failed WhatsApp dispatch: ${e.message}")
            false
        }
    }
}
