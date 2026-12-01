import React, { useState } from 'react';
import { formatVnd } from '../services/api';

export const BANK_INFO = {
  bankCode: 'TPB',
  bankName: 'TPBank',
  accountNo: '00005757636',
  accountNoDisplay: '0000 5757 636',
  accountName: 'DOAN XUAN NAM',
};

interface VietQrPaymentCardProps {
  amount: number;
  transferNote: string;
}

export const VietQrPaymentCard: React.FC<VietQrPaymentCardProps> = ({ amount, transferNote }) => {
  const [useStaticQr, setUseStaticQr] = useState(false);
  const [copied, setCopied] = useState<string>('');

  const roundedAmount = Math.max(0, Math.round(amount));
  const dynamicQrUrl = `https://img.vietqr.io/image/${BANK_INFO.bankCode}-${BANK_INFO.accountNo}-compact2.png?amount=${roundedAmount}&addInfo=${encodeURIComponent(
    transferNote
  )}&accountName=${encodeURIComponent(BANK_INFO.accountName)}`;

  const handleCopy = (label: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(''), 2000);
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-zinc-900">Thanh toán VietQR — {BANK_INFO.bankName}</p>
          <p className="text-[11px] text-zinc-500">Quét mã bằng ứng dụng ngân hàng bất kỳ</p>
        </div>
        <button
          type="button"
          onClick={() => setUseStaticQr((v) => !v)}
          className="px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-[11px] font-semibold text-zinc-600 hover:border-zinc-900 hover:text-zinc-950 transition cursor-pointer"
        >
          {useStaticQr ? 'QR điền sẵn tiền' : 'Xem QR gốc TPBank'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
        <div className="sm:col-span-5 bg-white rounded-xl border border-zinc-200 p-2 flex items-center justify-center">
          <img
            src={useStaticQr ? '/tpbank-qr.jpg' : dynamicQrUrl}
            onError={() => setUseStaticQr(true)}
            alt="Mã VietQR TPBank DOAN XUAN NAM"
            className="w-full max-w-[190px] rounded-lg object-contain"
          />
        </div>

        <div className="sm:col-span-7 space-y-2 text-xs">
          <div className="flex justify-between items-center py-1.5 border-b border-zinc-200/70">
            <span className="text-zinc-500">Ngân hàng</span>
            <span className="font-semibold text-zinc-900">{BANK_INFO.bankName}</span>
          </div>
          <div className="flex justify-between items-center py-1.5 border-b border-zinc-200/70">
            <span className="text-zinc-500">Chủ tài khoản</span>
            <span className="font-semibold text-zinc-900">{BANK_INFO.accountName}</span>
          </div>
          <div className="flex justify-between items-center py-1.5 border-b border-zinc-200/70">
            <span className="text-zinc-500">Số tài khoản</span>
            <button
              type="button"
              onClick={() => handleCopy('stk', BANK_INFO.accountNo)}
              className="font-mono font-bold text-zinc-950 hover:underline cursor-pointer"
            >
              {BANK_INFO.accountNoDisplay} {copied === 'stk' ? '(Đã chép)' : ''}
            </button>
          </div>
          <div className="flex justify-between items-center py-1.5 border-b border-zinc-200/70">
            <span className="text-zinc-500">Số tiền</span>
            <span className="font-extrabold text-sm text-rose-600">{formatVnd(roundedAmount)}</span>
          </div>
          <div className="flex justify-between items-center py-1.5">
            <span className="text-zinc-500">Nội dung CK</span>
            <button
              type="button"
              onClick={() => handleCopy('note', transferNote)}
              className="font-mono font-semibold text-zinc-800 hover:underline cursor-pointer"
            >
              {transferNote} {copied === 'note' ? '(Đã chép)' : ''}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
