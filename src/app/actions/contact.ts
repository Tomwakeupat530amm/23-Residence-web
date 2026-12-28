"use server"

import { prisma } from "@/lib/prisma"
import { escapeTelegramHtml, sendTelegramMessage } from "@/lib/notify"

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

    // Send Telegram Notification safely with HTML escaping
    const htmlText = [
      '🔔 <b>LIÊN HỆ MỚI</b> 🔔',
      '',
      `👤 <b>Khách hàng:</b> ${escapeTelegramHtml(name)}`,
      `📞 <b>SĐT:</b> ${escapeTelegramHtml(phone || 'Không có')}`,
      `📧 <b>Email:</b> ${escapeTelegramHtml(email)}`,
      '',
      '📝 <b>Lời nhắn:</b>',
      escapeTelegramHtml(message),
    ].join('\n');

    await sendTelegramMessage(htmlText);

    return { success: true };
  } catch (error) {
    console.error("Error submitting contact form", error);
    return { success: false, error: "Đã xảy ra lỗi hệ thống, vui lòng thử lại sau" };
  }
}
