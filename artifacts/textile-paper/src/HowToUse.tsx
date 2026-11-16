import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, X } from 'lucide-react';
import './how-to-use.css';

const instructions = [
  {
    title: 'Beam और Page से काम अलग रखें',
    text: 'ऊपर New beam से Bright, Roto, Kota जैसी अपनी Beam बनाएँ। उसके नीचे + से नया Page जोड़ें। हर Page में 1–12 Weft की अपनी क्वालिटी, डिज़ाइन और फाइलें रहती हैं। पेंसिल से नाम और (…) से रंग बदल सकते हैं।',
  },
  {
    title: 'Weft क्वालिटी चुनें और नाम दें',
    text: 'Choose papers में अपनी जरूरत के Weft नंबर चुनकर Apply करें। Quality name में क्वालिटी का नाम लिखें। उसके ऊपर की संख्या बताती है कि उस क्वालिटी में कितने डिज़ाइन बने हैं। छोटे पेपर पर क्लिक करके काम शुरू करें।',
  },
  {
    title: 'पेपर पर सीधे जानकारी भरें',
    text: 'मुख्य हेडिंग, Design No., Width, Warp, Denier, Yarn और R × P सीधे अपने खाने में भरें। Warp या Weft के + से अतिरिक्त लाइन जोड़ें। Selvedge और Lino की जानकारी भी जरूरत के अनुसार भरें।',
  },
  {
    title: 'हर नए डिज़ाइन की जरूरी एंट्री करें',
    text: 'हर नए पेपर में अपना अलग Design No., Design Height (इंच में) और हर Weft का CARD भरें। Quality name पहले से हो तब भी डिज़ाइन नंबर जोड़ना जरूरी है। लाल चमक वाले खाने छूटी हुई जरूरी जानकारी की याद दिलाते हैं।',
  },
  {
    title: 'गणना और Fill guide',
    text: 'CARD और Design Height भरने पर Average Pick और W. P/M की गणना होती है। ON LOOM PICK जरूरत पड़ने पर मैनुअल बदल सकते हैं। बाएँ नीचे Fill guide दबाएँ—यह एक-एक खाना भरने में मदद करता है। Next, Back और Skip से आगे-पीछे जाएँ।',
  },
  {
    title: 'एक जैसी जानकारी के लिए Apply / Reset',
    text: 'Warp सही भरने के बाद Apply Warp Details से उसी Page की 1–12 Weft क्वालिटी के पेपरों पर लागू करें। मुख्य हेडिंग के लिए Apply Title और उसी Weft क्वालिटी की जानकारी के लिए Apply Weft Details है। Reset से पहले उसका दायरा पढ़ें; confirmation में Cancel करके लौट सकते हैं।',
  },
  {
    title: 'नया पेपर या पुराने की कॉपी बनाएँ',
    text: 'New paper से चुनी हुई Weft क्वालिटी का नया डिज़ाइन बनाएँ। साइड के छोटे पेपर के नीचे + से उसकी कॉपी बनती है और उसी के नीचे दिखाई देती है। नाम बदलने तक Copy लिखा रहता है। कॉपी की अलग Design Files दोबारा अपलोड करें।',
  },
  {
    title: 'डिज़ाइन इमेज और असली फाइलें जोड़ें',
    text: 'पेपर के नीले INSERT IMAGE हिस्से से JPG, PNG या BMP इमेज लगाएँ। पेपर के नीचे Add files से समर्थित textile फाइलें रखें; जरूरत होने पर Sign in करें। एक पेपर में अधिकतम 20 फाइलें और हर फाइल 150 MB तक हो सकती है। फाइल के Download से असली फाइल मिलती है; माउस रखने पर पूरा नाम दिखाई देता है।',
  },
  {
    title: 'एक पेपर और सभी पेपरों का प्रिंट / सेव',
    text: 'बड़े पेपर के नीचे दाएँ Print / JPG सिर्फ खुले हुए पेपर के लिए है। एडिट स्क्रीन पर छोटे पेपरों के ऊपर Print All | PDF | JPG उसी Page की खुली हुई Weft क्वालिटी के सभी बने डिज़ाइनों के लिए है—जैसे 2 Weft में सिर्फ 2 Weft के पेपर। मुख्य 1–12 Weft वाली स्क्रीन के नीचे यही बटन पूरे Page की सभी Weft क्वालिटी के बने डिज़ाइन निकालते हैं। JPG में चुने हुए फ़ोल्डर में Beam नाम → Page नाम → Design No.jpg बनता है। फ़ोल्डर की अनुमति न मिले तो ZIP डाउनलोड करके अपनी जगह पर निकालें।',
  },
  {
    title: 'ज़ूम और सुरक्षित तरीके से काम',
    text: 'नीचे Zoom के −, + और स्लाइडर से पेपर छोटा-बड़ा करें। Fit screen से पेपर और उसकी फाइलें साथ देखें। Delete दबाने से पहले confirmation पढ़ें—Beam या Page हटाने पर उसके अंदर के पेपर और फाइलें भी हट सकती हैं। सेव होने की चेतावनी दिखे तो काम सुरक्षित होने तक टैब बंद न करें।',
  },
];

export default function HowToUse({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    else if (!open && element?.open) element.close();
  }, [open]);

  return <>
    <button ref={trigger} type="button" className="how-to-use-button" data-testid="button-how-to-use"
      aria-haspopup="dialog" aria-expanded={open} aria-controls="how-to-use-dialog"
      onClick={() => onOpenChange(true)}><BookOpen size={17} aria-hidden="true" /><span>How to use</span></button>
    {createPortal(
      <dialog ref={dialog} id="how-to-use-dialog" className="how-to-use-dialog no-print"
        aria-labelledby="how-to-use-title" data-testid="how-to-use-dialog"
        onClose={() => { onOpenChange(false); trigger.current?.focus(); }}>
        <header>
          <div><span className="how-to-use-eyebrow">TEXTILE PAPER SHEET BUILDER</span><h2 id="how-to-use-title">सॉफ्टवेयर कैसे इस्तेमाल करें</h2></div>
          <button type="button" aria-label="Close how to use" onClick={() => onOpenChange(false)}><X size={21} /></button>
        </header>
        <div className="how-to-use-content">
          <p className="how-to-use-intro">अपना काम इस क्रम में रखें: <strong>Beam → Page → Weft क्वालिटी → डिज़ाइन पेपर</strong></p>
          <ol>{instructions.map(step => <li key={step.title}><h3>{step.title}</h3><p>{step.text}</p></li>)}</ol>
        </div>
        <footer><button className="btn btn-primary" type="button" onClick={() => onOpenChange(false)}>समझ गया</button></footer>
      </dialog>, document.body,
    )}
  </>;
}
