import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n";
import { getDictionary } from "@/lib/getDictionary";

export interface LocaleLayoutProps {
  children: React.ReactNode;
  params: {
    lang: Locale;
  };
}

export async function generateMetadata({
  params,
}: LocaleLayoutProps): Promise<Metadata> {
  const dictionary = await getDictionary(params.lang);

  return {
    title: {
      template: "%s | very-princess",
      default: dictionary.home.title,
    },
    description: dictionary.home.description,
    openGraph: {
      siteName: "very-princess",
      title: dictionary.home.title,
      description: dictionary.home.description,
      type: "website",
      locale:
        params.lang === "en"
          ? "en_US"
          : params.lang === "es"
            ? "es_ES"
            : "ja_JP",
    },
  };
}

export default function LocaleLayout({ children }: LocaleLayoutProps) {
  return <>{children}</>;
}
