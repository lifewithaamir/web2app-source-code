import { ArrowRight, BadgeCheck } from 'lucide-react';
import { Link } from 'wouter';
import { useLanguage } from '@/lib/i18n';

const REVIEW_PIN_HANDOFF_KEY = 'webtoapp:review-pin-handoff';
const PROMPT_COPY: Record<string, [string, string, string]> = {
  en:['Build complete? Tell us how it went.','Your feedback stays private until it is approved. Your PIN is passed securely for this visit only.','Review your build'],
  de:['Build abgeschlossen? Wie lief es?','Dein Feedback bleibt bis zur Freigabe privat. Deine PIN wird nur für diesen Besuch sicher übernommen.','Build bewerten'],
  fr:['Votre build est terminé ? Racontez-nous.','Votre avis reste privé jusqu’à validation. Votre PIN est transmis de façon sécurisée pour cette visite uniquement.','Évaluer votre build'],
  es:['¿Terminó tu build? Cuéntanos.','Tu opinión será privada hasta que se apruebe. El PIN se usa de forma segura solo durante esta visita.','Valorar tu build'],
  it:['Build completato? Raccontaci com’è andata.','La recensione resta privata fino all’approvazione. Il PIN viene passato in modo sicuro solo per questa visita.','Recensisci il build'],
  nl:['Build afgerond? Vertel hoe het ging.','Je feedback blijft privé tot goedkeuring. Je PIN wordt alleen voor dit bezoek veilig doorgegeven.','Beoordeel je build'],
  pt:['Build concluído? Conte-nos como correu.','A avaliação fica privada até à aprovação. O PIN é transmitido com segurança apenas nesta visita.','Avaliar o build'],
  pl:['Build gotowy? Opowiedz, jak poszło.','Opinia pozostaje prywatna do zatwierdzenia. PIN jest bezpiecznie przekazywany tylko podczas tej wizyty.','Oceń build'],
  tr:['Build tamamlandı mı? Deneyiminizi paylaşın.','Yorumunuz onaya kadar gizli kalır. PIN yalnızca bu ziyaret için güvenli şekilde aktarılır.','Build’i değerlendirin'],
  ar:['اكتمل البناء؟ أخبرنا عن تجربتك.','تبقى ملاحظاتك خاصة حتى الموافقة. يُمرر PIN بأمان لهذه الزيارة فقط.','قيّم عملية البناء'],
  ur:['بلڈ مکمل؟ اپنا تجربہ بتائیں۔','منظوری تک آپ کی رائے نجی رہے گی۔ PIN صرف اس دورے کے لیے محفوظ طریقے سے منتقل ہوگی۔','بلڈ کی رائے دیں'],
  ru:['Сборка готова? Расскажите, как всё прошло.','Отзыв останется приватным до одобрения. PIN безопасно передаётся только для этого визита.','Оценить сборку'],
  zh:['构建完成了吗？分享您的体验。','您的反馈在获批前保持私密。PIN 仅在本次访问中安全传递。','评价您的构建'],
  ja:['ビルド完了後の感想をお聞かせください。','承認されるまで非公開です。PINは今回の訪問に限り安全に引き継がれます。','ビルドをレビュー'],
  ko:['빌드가 완료되었나요? 경험을 들려주세요.','승인 전까지 비공개이며 PIN은 이번 방문에서만 안전하게 전달됩니다.','빌드 후기 작성'],
};

export function ReviewLinkPrompt({ pin }: { pin: string }) {
  const { language } = useLanguage();
  const [title, description, action] = PROMPT_COPY[language] ?? PROMPT_COPY.en;
  return <aside className="review-prompt" data-testid="review-prompt">
    <div className="review-prompt-copy">
      <b>{title}</b>
      <span>{description}</span>
    </div>
    <Link
      href="/reviews"
      className="btn-quiet"
      data-testid="link-write-review"
      onClick={() => {
        try {
          window.sessionStorage.setItem(REVIEW_PIN_HANDOFF_KEY, pin);
        } catch {
          // The reviewer can still enter their PIN manually if storage is unavailable.
        }
      }}
    >
      <BadgeCheck size={15}/> {action} <ArrowRight size={14}/>
    </Link>
  </aside>;
}
