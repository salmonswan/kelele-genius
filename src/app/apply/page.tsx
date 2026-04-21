import Link from "next/link";
import Image from "next/image";

export default function ApplyPage() {
  return (
    <div className="min-h-screen bg-kelele-gray-light flex items-center justify-center px-4 py-8">
      <div
        className="w-full max-w-[560px] bg-white rounded-3xl px-7 md:px-12 py-10"
        style={{ boxShadow: "0 30px 60px -20px rgba(0,0,0,0.15)" }}
      >
        <div className="flex justify-center">
          <Image
            src="/brand/k-empower-pos.png"
            alt="Kelele"
            width={140}
            height={48}
            className="h-12 w-auto object-contain"
          />
        </div>

        <h1 className="mt-8 text-center font-heading font-bold text-2xl text-kelele-dark">
          Creator Application
        </h1>
        <p className="mt-2 text-center text-sm text-kelele-gray-mid leading-relaxed">
          The full application wizard is coming in the next phase. For now, use
          the short form on the login page to request an invite.
        </p>

        <Link
          href="/login"
          className="mt-8 w-full py-3.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark transition-colors flex items-center justify-center"
        >
          Back to Login
        </Link>
      </div>
    </div>
  );
}
