# Đặc tả yêu cầu (Specification) - Sửa lỗi luồng Checkout

## 1. Vấn đề hiện tại (Problem Statement)
* Khi người dùng vào trang "Chọn phòng" mà **không** thực hiện tìm kiếm qua thanh Booking Bar (không truyền param ngày tháng vào URL), các biến `checkIn` và `checkOut` bị rỗng.
* Do đó, nút "Đặt Ngay" tự động render đường dẫn chứa chuỗi chữ `"undefined"`: `/checkout?roomId=...&checkIn=undefined&checkOut=undefined`.
* Ở lần can thiệp trước, tôi đã thiết lập trang Checkout chặn những URL chứa chữ `"undefined"` để tránh lỗi hiển thị `NaN đêm` / `NaN đ`. Hậu quả là người dùng bị đẩy sang trang "Thiếu thông tin đặt phòng".

## 2. Yêu cầu nghiệp vụ (Business Requirements)
1. **Trải nghiệm liền mạch:** Nút "Đặt Ngay" trên trang Search luôn phải khả dụng và điều hướng thành công đến trang Checkout.
2. **Logic ngày mặc định:** 
   * Nếu người dùng chưa chọn ngày, khi bấm "Đặt Ngay", hệ thống phải tự động truyền giá trị mặc định (Ví dụ: `checkIn` = Hôm nay, `checkOut` = Ngày mai) vào URL.
   * Logic ngày mặc định này phải được đồng bộ hiển thị ở cả trang Search và Checkout.
3. **Chặn lỗi hiển thị:** Triệt tiêu hoàn toàn trường hợp hiển thị `NaN` (Not a Number) trong phần tính toán số đêm và giá tiền.

## 3. Phạm vi ảnh hưởng (Scope)
* **File liên quan:** `src/app/search/page.tsx` và `src/app/checkout/page.tsx`.
* Không làm thay đổi giao diện, chỉ can thiệp vào logic xử lý chuỗi URL (SearchParams).
