import Anthropic from '@anthropic-ai/sdk';
import config from '../config.js';
import { getToolsForUser } from './tools.js';
import { buildSystemPrompt } from './system-prompt.js';
import { executeTool } from './tool-executor.js';
import { isGoogleConnected } from '../google/auth.js';

let anthropic = null;

function getClient() {
  if (!config.anthropicKey) return null;
  if (!anthropic) {
    anthropic = new Anthropic({ apiKey: config.anthropicKey });
  }
  return anthropic;
}

export function isClaudeAvailable() {
  return !!config.anthropicKey;
}

const MAX_TOOL_ROUNDS = 5;

export async function converse(userId, messages) {
  const client = getClient();
  if (!client) return null;

  const systemPrompt = buildSystemPrompt(userId);
  const googleConnected = isGoogleConnected(userId);
  const tools = getToolsForUser(googleConnected);

  let currentMessages = messages.map(m => ({
    role: m.role,
    content: m.content,
  }));

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    let response;
    try {
      response = await client.messages.create({
        model: config.claudeModel,
        max_tokens: 1024,
        system: systemPrompt,
        tools,
        messages: currentMessages,
      });
    } catch (err) {
      console.error('[Claude] API error:', err.message);
      return null; // Trigger fallback
    }

    // If Claude is done talking, extract text
    if (response.stop_reason === 'end_turn') {
      return response.content
        .filter(b => b.type === 'text')
        .map(b => b.text)
        .join('\n');
    }

    // Process tool calls
    if (response.stop_reason === 'tool_use') {
      const toolResults = [];
      for (const block of response.content) {
        if (block.type === 'tool_use') {
          try {
            const result = await executeTool(block.name, block.input, userId);
            toolResults.push({
              type: 'tool_result',
              tool_use_id: block.id,
              content: JSON.stringify(result),
            });
          } catch (err) {
            console.error(`[Claude] Tool ${block.name} error:`, err.message);
            toolResults.push({
              type: 'tool_result',
              tool_use_id: block.id,
              content: JSON.stringify({ error: err.message }),
              is_error: true,
            });
          }
        }
      }

      // Continue conversation with tool results
      currentMessages.push({ role: 'assistant', content: response.content });
      currentMessages.push({ role: 'user', content: toolResults });
      continue;
    }

    // Unexpected stop reason — return whatever text we have
    const text = response.content
      .filter(b => b.type === 'text')
      .map(b => b.text)
      .join('\n');
    return text || 'I seem to have gotten a bit tangled up. Could you try that again?';
  }

  return "I went through quite a few steps there and need to stop. Could you rephrase or simplify your request?";
}
