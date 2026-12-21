import { useEffect } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { X } from 'lucide-react';

export default function Scanner({ onScanSuccess, onClose }) {
  useEffect(() => {
    const scanner = new Html5QrcodeScanner(
      "reader",
      { 
        fps: 10, 
        qrbox: { width: 250, height: 150 },
        aspectRatio: 1.0
      },
      false
    );

    scanner.render(
      (decodedText) => {
        scanner.clear().then(() => {
          onScanSuccess(decodedText);
        });
      },
      () => {} // Ignora erros contínuos enquanto procura o código
    );

    return () => {
      scanner.clear().catch(() => {});
    };
  }, [onScanSuccess]);

  return (
    <div className="fixed inset-0 bg-black/90 z-50 flex flex-col justify-between p-4">
      <div className="flex justify-between items-center text-white pt-2">
        <h2 className="text-2xl font-bold">Aponte para o código</h2>
        <button 
          onClick={onClose}
          className="bg-red-600 p-3 rounded-full text-white active:scale-95"
        >
          <X size={32} />
        </button>
      </div>
      
      <div id="reader" className="w-full max-w-md mx-auto bg-white rounded-2xl overflow-hidden"></div>
      
      <p className="text-center text-white text-lg pb-6">
        Mantenha o código de barras dentro do quadrado
      </p>
    </div>
  );
}
