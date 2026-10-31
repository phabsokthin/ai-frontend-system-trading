
import { NextResponse } from "next/server";

const TELEGRAM_API = "https://api.telegram.org";

export async function GET() {
  const token = process.env.TELEGRAM_BOT_TOKEN;

  if (!token) {
    return NextResponse.json(
      { success: false, error: "TELEGRAM_BOT_TOKEN is missing" },
      { status: 500 }
    );
  }

  try {
    const response = await fetch(
      `${TELEGRAM_API}/bot${token}/getUpdates`,
      { cache: "no-store" }
    );

    const data = await response.json();

    if (!response.ok || !data.ok) {
      return NextResponse.json(
        { success: false, error: data.description ?? "Telegram request failed" },
        { status: 502 }
      );
    }

    const rawUpdates = Array.isArray(data.result) ? data.result : [];

    const updates = rawUpdates.map((update: any) => {
      const message =
        update.message ??
        update.channel_post ??
        update.edited_message ??
        update.callback_query?.message ??
        update.my_chat_member;

      const chat = message?.chat ?? update.chat;
      const from = message?.from ?? update.from;
      const chatId = chat?.id ?? from?.id ?? null;
      const text = message?.text ?? update.callback_query?.data ?? null;

      return {
        update_id: update.update_id,
        chat_id: chatId,
        chatId: chatId,
        chat_type: chat?.type ?? null,
        username: chat?.username ?? from?.username ?? null,
        first_name: chat?.first_name ?? from?.first_name ?? null,
        text,
      };
    });

    const uniqueChatsMap = new Map<number | string, any>();
    for (const u of updates) {
      if (u.chat_id != null && !uniqueChatsMap.has(u.chat_id)) {
        uniqueChatsMap.set(u.chat_id, {
          chat_id: u.chat_id,
          chatId: u.chat_id,
          type: u.chat_type,
          name: [u.first_name, u.username ? `(@${u.username})` : ""].filter(Boolean).join(" "),
          last_text: u.text,
        });
      }
    }

    const uniqueChats = Array.from(uniqueChatsMap.values());
    const latestChat = uniqueChats.length > 0 ? uniqueChats[uniqueChats.length - 1] : null;

    return NextResponse.json({
      success: true,
      chat_id: latestChat?.chat_id ?? null,
      chatId: latestChat?.chatId ?? null,
      configured_chat_id: process.env.TELEGRAM_CHAT_ID || null,
      unique_chats: uniqueChats,
      updates,
      hint: uniqueChats.length === 0
        ? "Open your bot in Telegram, press Start, and send a message."
        : `Copy your chat_id (${latestChat?.chat_id}) into .env.local as TELEGRAM_CHAT_ID=${latestChat?.chat_id}`,
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to connect to Telegram" },
      { status: 502 }
    );
  }
}

export async function POST(request: Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const configuredChatId = process.env.TELEGRAM_CHAT_ID;

  if (!token) {
    return NextResponse.json(
      { success: false, error: "TELEGRAM_BOT_TOKEN is missing" },
      { status: 500 }
    );
  }

  try {
    const body = await request.json();
    const chatId = String(
      body.chat_id ?? body.chatId ?? configuredChatId ?? ""
    ).trim();
    const message = body.message ?? body.text;

    if (!chatId || !/^-?\d+$/.test(chatId)) {
      return NextResponse.json(
        {
          success: false,
          error: "A numeric chat_id is required. Set TELEGRAM_CHAT_ID or send chat_id in the request.",
        },
        { status: 400 }
      );
    }

    if (typeof message !== "string" || !message.trim()) {
      return NextResponse.json(
        { success: false, error: "A non-empty message is required" },
        { status: 400 }
      );
    }

    const response = await fetch(
      `${TELEGRAM_API}/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: message.trim(),
        }),
        cache: "no-store",
      }
    );

    const data = await response.json();

    if (!response.ok || !data.ok) {
      return NextResponse.json(
        {
          success: false,
          error: data.description ?? "Telegram delivery failed",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Telegram message sent",
      message_id: data.result.message_id,
      chat_id: data.result.chat.id,
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid request or Telegram connection failed" },
      { status: 400 }
    );
  }
}
