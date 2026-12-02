package com.velmora.vic.memories

import kotlinx.serialization.Serializable

@Serializable
data class MemoryRecord(
    val id: String,
    val ownerId: String = "",
    val owner_id: String = "",
    val category: String = "fact",
    val content: String,
    val importance: String = "medium",
    val source: String? = null,
    val createdAt: String = "",
    val created_at: String = "",
    val updatedAt: String = "",
    val updated_at: String = ""
)

@Serializable
data class MemoriesListResponse(
    val memories: List<MemoryRecord> = emptyList()
)

@Serializable
data class MemorySingleResponse(
    val memory: MemoryRecord
)

@Serializable
data class MemoryCreateBody(
    val content: String,
    val category: String = "fact",
    val importance: String = "medium"
)
