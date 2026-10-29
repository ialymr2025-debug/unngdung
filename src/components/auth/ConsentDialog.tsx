// Thông báo và chấp thuận việc sử dụng tên người dùng — hiện trước màn hình đăng nhập.
// Chỉ khi người dùng chọn "Đồng ý và tiếp tục" mới hiện ô đăng nhập.
import React from 'react';
import { motion } from 'motion/react';
import { ShieldCheck } from 'lucide-react';

const MUC: { title: string; body: string }[] = [
  { title: '1. Dữ liệu sử dụng', body: 'Chỉ thu thập và lưu trữ tên người dùng/tài khoản được cấp để phục vụ đăng nhập, phân quyền và khai thác dữ liệu, kho dùng chung.' },
  { title: '2. Mục đích sử dụng', body: 'Tên người dùng chỉ được sử dụng cho hoạt động vận hành, quản lý quyền truy cập và khai thác dữ liệu nội bộ trên pxvhialy.vn; không sử dụng cho mục đích quảng cáo, thương mại hoặc mục đích khác ngoài phạm vi công việc.' },
  { title: '3. Phạm vi truy cập', body: 'Tên người dùng chỉ được cung cấp cho quản trị viên và người có trách nhiệm quản lý, vận hành hệ thống khi cần thiết. Không công khai hoặc chia sẻ cho người không có nhiệm vụ.' },
  { title: '4. Bảo vệ và thời hạn lưu trữ', body: 'Tên người dùng được quản lý trong phạm vi hệ thống nội bộ và được lưu trong thời gian cần thiết để cấp quyền, quản trị và khai thác dữ liệu. Khi không còn nhu cầu sử dụng, tài khoản sẽ được khóa hoặc xử lý theo quy định của đơn vị.' },
  { title: '5. Xác nhận của người dùng', body: 'Bằng việc chọn “Đồng ý và tiếp tục”, người dùng xác nhận đã đọc, hiểu và đồng ý với nội dung trên; đồng thời cam kết sử dụng tài khoản đúng mục đích, không chia sẻ tài khoản và tuân thủ quy định bảo mật, khai thác dữ liệu của đơn vị.' },
];

export function ConsentDialog({ onAgree, onDecline }: { onAgree: () => void; onDecline: () => void }) {
  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-title"
      initial={{ y: 14, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.35 }}
      className="relative w-full max-w-[640px] my-auto bg-white text-slate-800 shadow-2xl flex flex-col max-h-[calc(100dvh-2rem)]"
    >
      <div className="px-6 sm:px-8 pt-6 pb-4 text-center border-b border-slate-200">
        <ShieldCheck size={30} className="mx-auto text-blue-700" />
        <h2 id="consent-title" className="mt-2 text-[20px] sm:text-[22px] font-extrabold uppercase text-slate-900">Thông báo và chấp thuận</h2>
        <p className="mt-1 text-[14px] sm:text-[15px] font-bold text-slate-700">Về việc sử dụng tên người dùng trên cổng pxvhialy.vn</p>
      </div>
      <div className="px-6 sm:px-8 py-5 overflow-y-auto text-[14.5px] leading-relaxed space-y-4">
        <p>Phân xưởng Vận hành Ialy sử dụng tên người dùng khi đăng nhập cổng pxvhialy.vn để nhận diện người sử dụng, cấp quyền truy cập và phục vụ việc khai thác dữ liệu, kho dùng chung của đơn vị.</p>
        {MUC.map((m) => (
          <div key={m.title}>
            <p className="font-bold text-slate-900">{m.title}</p>
            <p className="mt-1 pl-4 text-slate-700">{m.body}</p>
          </div>
        ))}
        <p className="text-right font-bold text-slate-900 pt-2">Phân xưởng Vận hành Ialy</p>
      </div>
      <div className="px-6 sm:px-8 py-4 border-t border-slate-200 flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
        <button type="button" onClick={onDecline}
          className="px-5 py-3 border border-slate-300 text-slate-700 font-bold text-[14px] hover:bg-slate-100 transition">
          Không đồng ý
        </button>
        <button type="button" onClick={onAgree} autoFocus
          className="px-5 py-3 bg-blue-700 text-white font-bold text-[14px] hover:bg-blue-800 transition">
          Đồng ý và tiếp tục
        </button>
      </div>
    </motion.div>
  );
}

/** Hiện khi người dùng chọn "Không đồng ý": không cho vào trang đăng nhập. */
export function ConsentDeclined({ onReview }: { onReview: () => void }) {
  return (
    <motion.div
      initial={{ y: 14, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="relative w-full max-w-[420px] my-auto bg-black/60 backdrop-blur-xl border border-white/15 text-white p-7 text-center"
    >
      <p className="text-[17px] font-bold">Bạn chưa đồng ý với thông báo sử dụng tên người dùng</p>
      <p className="mt-3 text-[14px] text-white/70 leading-relaxed">Cần chọn “Đồng ý và tiếp tục” mới có thể đăng nhập cổng pxvhialy.vn.</p>
      <button type="button" onClick={onReview}
        className="mt-6 w-full py-3 border-2 border-white font-bold text-[14px] tracking-[0.1em] hover:bg-white hover:text-black transition-colors">
        XEM LẠI THÔNG BÁO
      </button>
    </motion.div>
  );
}
