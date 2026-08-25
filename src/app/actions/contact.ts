"use server"

import { prisma } from "@/lib/prisma"

export async function submitContactForm(formData: FormData) {
  try {
    const name = formData.get("name")?.toString().trim();
    const phone = formData.get("phone")?.toString().trim();
    const email = formData.get("email")?.toString().trim();
    const message = formData.get("message")?.toString().trim();

    if (!name || !email || !message) {
      return { success: false, error: "Vui lòng điền đầy đủ Tên, Email và Lời nhắn" };
    }

    // Save to database
    await prisma.contactMessage.create({
      data: {
        name,
        phone,
        email,
        message,
      },
    });

    // Send Telegram Notification asynchronously
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (botToken && chatId) {
      const text = `🔔 *LIÊN HỆ MỚI* 🔔\n\n👤 *Khách hàng:* ${name}\n📞 *SĐT:* ${phone || "Không có"}\n📧 *Email:* ${email}\n\n📝 *Lời nhắn:*\n${message}`;
      const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
      
      // Fire and forget, no await
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: text,
          parse_mode: "Markdown",
        }),
      }).catch((err) => {
        console.error("Failed to send telegram message", err);
      });
    }

    return { success: true };
  } catch (error) {
    console.error("Error submitting contact form", error);
    return { success: false, error: "Đã xảy ra lỗi hệ thống, vui lòng thử lại sau" };
  }
}
