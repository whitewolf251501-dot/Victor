# VIC CONFIGURATION SCHEMA

**Status:** Blueprint for Roadmap 1 Phase 6 (`R1-P6-01`) — must be built so the owner configures VIC completely via UI with versioned persistence, validation, import/export, history, and rollback.

## 17 Configuration Sections
1. Identity · 2. Personality · 3. Communication · 4. Humour & Sarcasm · 5. Relationship · 6. Social Intelligence · 7. Personal Intelligence · 8. Executive Intelligence · 9. Memory · 10. Proactive Interaction · 11. Autonomy & Permissions · 12. Voice & Language · 13. Custom System Instructions · 14. Custom Behaviour Instructions · 15. Mission Settings · 16. Privacy & Retention · 17. Configuration History

## 10 Layered Prompt Stack (Precedence Order)
1. **Safety & Permission Policies** *(Immutable system layer — cannot be overridden by owner prompts)*
2. **Core Identity** *(Stable)*
3. **Personality Engine**
4. **Communication Style**
5. **Relationship Model**
6. **Intelligence Directives**
7. **Autonomy Rules** *(Bounded by Layer 1)*
8. **Memory Directives**
9. **Behaviour Adaptation**
10. **Mission Intelligence**

## Versioning & Security Contract
- Stored in `user_studio_state` (with versioned history snapshots inside structured JSONB or dedicated config history array).
- Never store raw API secrets in exported JSON config bundles.
- Preview/test endpoint allows dry-run conversation with candidate config before applying.
- Rollback restores any prior version snapshot atomically.
