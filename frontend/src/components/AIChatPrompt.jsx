import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, Send, Bot, User, Volume2, Copy, Check, CornerDownLeft, Mic, MicOff, RefreshCw, Square, Loader2 } from 'lucide-react';
import { sendAgroChatPrompt } from '../services/api';
import ChatText from './ChatText';
import { plainText } from '../services/chatFormat';
import { speak, stopSpeaking } from '../services/speech';

export default function AIChatPrompt({ language, gpsLocation, onIntakeComplete }) {
  const formatTime = () => {
    return new Date().toLocaleTimeString(language === 'bn' ? 'bn-BD' : 'en-US', { hour: '2-digit', minute: '2-digit' });
  };

  const [messages, setMessages] = useState([
    {
      sender: 'ai',
      text: language === 'bn' 
        ? 'স্বাগতম! আমি আপনার অঙ্কুর (Onkur) সহকারী। ফসল, সার, কীটনাশক বা রোগবালাই নিয়ে যেকোনো প্রশ্ন মুখে বলুন বা লিখে জানান, আমি সাথে সাথে সমাধান দিচ্ছি।'
        : 'Welcome! I am your Onkur (অঙ্কুর) agricultural assistant. Ask me anything via voice or text about crops, fertilizers, pesticides, or plant diseases.',
      time: new Date().toLocaleTimeString(language === 'bn' ? 'bn-BD' : 'en-US', { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [inputPrompt, setInputPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState(null);
  // Listen button: which answer is loading or playing, and which one could not be read
  const [speech, setSpeech] = useState({ index: null, state: 'idle' });
  const [speechErrorIndex, setSpeechErrorIndex] = useState(null);

  useEffect(() => () => stopSpeaking(), []);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const recognitionRef = useRef(null);

  // Sync welcome message on language change if no user chat yet
  useEffect(() => {
    setMessages(prev => {
      if (prev.length === 1 && prev[0].sender === 'ai') {
        return [{
          sender: 'ai',
          text: language === 'bn' 
            ? 'স্বাগতম! আমি আপনার অঙ্কুর (Onkur) সহকারী। ফসল, সার, কীটনাশক বা রোগবালাই নিয়ে যেকোনো প্রশ্ন মুখে বলুন বা লিখে জানান, আমি সাথে সাথে সমাধান দিচ্ছি।'
            : 'Welcome! I am your Onkur (অঙ্কুর) agricultural assistant. Ask me anything via voice or text about crops, fertilizers, pesticides, or plant diseases.',
          time: new Date().toLocaleTimeString(language === 'bn' ? 'bn-BD' : 'en-US', { hour: '2-digit', minute: '2-digit' })
        }];
      }
      return prev;
    });
  }, [language]);

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {}
      }
    };
  }, []);

  const samplePrompts = language === 'bn' ? [
    'আলুর ব্লাইট রোগের সবচেয়ে কার্যকর চিকিৎসা কী?',
    'ধানের জমিতে কতদিন পর কোন সার দিতে হয়?',
    'টমেটোর পাতা কোঁকড়ানো রোগের প্রাকৃতিক ও রাসায়নিক প্রতিকার কী?',
    'বেগুনের ডগা ও ফল ছিদ্রকারী পোকার কীটনাশক ডোজ কত?'
  ] : [
    'How to treat Potato Late Blight organically and chemically?',
    'What is the ideal fertilizer schedule for Boro Rice?',
    'How to prevent and cure Tomato Leaf Curl Virus in Bangladesh?',
    'What is the dosage for Eggplant shoot and fruit borer?'
  ];

  // Auto-scroll to bottom whenever messages update or loading state changes
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleInputChange = (e) => {
    setInputPrompt(e.target.value);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendPrompt();
    }
  };

  const handleSendPrompt = async (textToSend) => {
    const query = textToSend || inputPrompt;
    if (!query.trim() || loading) return;

    const currentTime = formatTime();
    const newMsgList = [...messages, { sender: 'user', text: query, time: currentTime }];
    setMessages(newMsgList);
    setInputPrompt('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    setLoading(true);

    try {
      const locParam = gpsLocation?.areaName || (language === 'bn' ? 'বাংলাদেশ' : 'Bangladesh');
      const coords = Number.isFinite(gpsLocation?.lat) && Number.isFinite(gpsLocation?.lon)
        ? { lat: gpsLocation.lat, lon: gpsLocation.lon }
        : null;
      const data = await sendAgroChatPrompt(query, language, locParam, coords);
      setMessages([...newMsgList, { 
        sender: 'ai', 
        text: data.response,
        time: formatTime()
      }]);
    } catch (err) {
      console.error('Chat error:', err);
      setMessages([...newMsgList, { 
        sender: 'ai', 
        text: language === 'bn' 
          ? 'দুঃখিত, এআই প্রতিক্রিয়া পেতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।' 
          : 'Sorry, failed to fetch AI response. Please try again.',
        time: formatTime()
      }]);
    } finally {
      setLoading(false);
    }
  };

  const toggleListening = () => {
    if (isListening) {
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch (e) {}
      }
      setIsListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert(language === 'bn' 
        ? 'আপনার ব্রাউজারে সরাসরি ভয়েস সমর্থন নেই। অনুগ্রহ করে গুগল ক্রোম ব্রাউজার ব্যবহার করুন অথবা লিখে দিন।' 
        : 'Browser voice recognition is not supported. Please use Google Chrome or type your question.');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = language === 'bn' ? 'bn-BD' : 'en-US';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.onerror = (event) => {
        console.warn('Speech recognition status:', event.error);
        setIsListening(false);
      };

      recognition.onresult = (event) => {
        const speechResult = event.results[0][0].transcript;
        setInputPrompt(speechResult);
        handleSendPrompt(speechResult);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error('Speech start failed:', err);
      setIsListening(false);
    }
  };

  const speakText = async (text, idx) => {
    if (speech.index === idx && speech.state !== 'idle') {
      stopSpeaking();
      setSpeech({ index: null, state: 'idle' });
      return;
    }
    setSpeechErrorIndex(null);
    setSpeech({ index: idx, state: 'loading' });
    try {
      const started = await speak(text, language, {
        onEnd: () => setSpeech((cur) => (cur.index === idx ? { index: null, state: 'idle' } : cur)),
      });
      if (started) setSpeech((cur) => (cur.index === idx ? { index: idx, state: 'playing' } : cur));
    } catch {
      setSpeech((cur) => (cur.index === idx ? { index: null, state: 'idle' } : cur));
      setSpeechErrorIndex(idx);
    }
  };

  const copyToClipboard = (text, idx) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div className="card task-card ai-chat-container ai-chat-card">
      <div className="card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <div style={{
            background: '#ECFDF5',
            border: '1.5px solid #A7F3D0',
            borderRadius: '12px',
            padding: '0.45rem',
            color: '#059669',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <MessageSquare size={22} />
          </div>
          <h2 style={{ margin: 0 }}>{language === 'bn' ? 'এআই কৃষি চ্যাট ও পরামর্শ' : 'AI Agro Chat & Advisory'}</h2>
        </div>
      </div>

      <p className="card-desc">
        {language === 'bn'
          ? 'আপনার ফসল, সার, কীটনাশক, মাটি কিংবা রোগবালাই নিয়ে যেকোনো প্রশ্ন লিখুন। আমাদের এআই সাথে সাথে সঠিক বৈজ্ঞানিক পরামর্শ দেবে।'
          : 'Ask any questions about your crops, fertilizer schedule, pesticide dosage, or soil care. Get instant expert solutions.'}
      </p>

      {/* Suggested Prompt Chips */}
      <div className="sample-btn-group mb-3">
        {samplePrompts.map((p, idx) => (
          <button 
            key={idx} 
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => handleSendPrompt(p)}
            disabled={loading}
          >
            <MessageSquare size={13} color="#059669" />
            <span>{p}</span>
          </button>
        ))}
      </div>

      {/* Messenger-Style Chat Messages Log */}
      <div className="chat-messages-box">
        {messages.map((msg, index) => {
          const isUser = msg.sender === 'user';
          return (
            <div key={index} className={`chat-message-row ${isUser ? 'user-row' : 'ai-row'}`}>
              {/* Rich Avatar */}
              <div className="chat-rich-avatar">
                {isUser ? (
                  <div className="avatar-icon-wrapper user" title={language === 'bn' ? 'আপনি' : 'You'}>
                    <User size={19} />
                  </div>
                ) : (
                  <div className="avatar-icon-wrapper ai" title="অঙ্কুর (Onkur) Assistant">
                    <Bot size={20} />
                    <span className="online-indicator" title="Active" />
                  </div>
                )}
              </div>

              {/* Message Content Bubble */}
              <div className={`chat-bubble-container ${isUser ? 'user-container' : 'ai-container'}`}>
                <div className="chat-sender-label">
                  <span className="sender-name">
                    {isUser ? (
                      language === 'bn' ? 'আপনি' : 'You'
                    ) : (
                      <>
                        <span>অঙ্কুর</span>
                        <span className="ai-badge-tiny">{language === 'bn' ? 'সহকারী' : 'AI'}</span>
                      </>
                    )}
                  </span>
                  {msg.time && <span className="message-time">{msg.time}</span>}
                </div>

                <div className={`chat-bubble ${isUser ? 'user-bubble' : 'ai-bubble'}`}>
                  {isUser ? <p className="message-text">{msg.text}</p> : <ChatText text={msg.text} />}
                </div>

                {/* AI Action toolbar: Audio + Copy */}
                {!isUser && (
                  <div className="ai-message-actions">
                    <button 
                      type="button" 
                      className="bubble-action-btn"
                      onClick={() => speakText(plainText(msg.text), index)}
                      title={language === 'bn' ? 'অডিও শুনুন' : 'Listen audio'}
                    >
                      {speech.index === index && speech.state === 'loading' ? (
                        <><Loader2 size={13} className="spin" /><span>{language === 'bn' ? 'তৈরি হচ্ছে…' : 'Preparing…'}</span></>
                      ) : speech.index === index && speech.state === 'playing' ? (
                        <><Square size={12} /><span>{language === 'bn' ? 'থামান' : 'Stop'}</span></>
                      ) : (
                        <><Volume2 size={13} /><span>{language === 'bn' ? 'শুনুন' : 'Listen'}</span></>
                      )}
                    </button>
                    <button 
                      type="button" 
                      className="bubble-action-btn"
                      onClick={() => copyToClipboard(plainText(msg.text), index)}
                      title={language === 'bn' ? 'কপি করুন' : 'Copy'}
                    >
                      {copiedIndex === index ? <Check size={13} className="text-emerald" /> : <Copy size={13} />}
                      <span>{copiedIndex === index ? (language === 'bn' ? 'কপি হয়েছে' : 'Copied!') : (language === 'bn' ? 'কপি' : 'Copy')}</span>
                    </button>
                    {speechErrorIndex === index && (
                      <span className="speech-error">
                        {language === 'bn' ? 'অডিও এখন পাওয়া যাচ্ছে না, একটু পরে আবার চেষ্টা করুন।' : 'Audio is not available right now. Please try again shortly.'}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Loading Indicator */}
        {loading && (
          <div className="chat-message-row ai-row">
            <div className="chat-rich-avatar">
              <div className="avatar-icon-wrapper ai">
                <Bot size={20} />
                <span className="online-indicator" />
              </div>
            </div>
            <div className="chat-bubble-container ai-container">
              <div className="chat-sender-label">
                <span className="sender-name">
                  <span>অঙ্কুর</span>
                  <span className="ai-badge-tiny">{language === 'bn' ? 'সহকারী' : 'AI'}</span>
                </span>
              </div>
              <div className="chat-bubble ai-bubble loading-bubble">
                <RefreshCw className="spin" size={16} />
                <span>{language === 'bn' ? 'পরামর্শ তৈরি হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...' : 'Reasoning with agronomic models...'}</span>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Spacious Modern Input Box */}
      <form onSubmit={(e) => { e.preventDefault(); handleSendPrompt(); }} className="chat-modern-input-wrapper mt-3">
        <textarea 
          ref={textareaRef}
          rows={2}
          className="chat-textarea" 
          placeholder={language === 'bn' ? 'আপনার কৃষি বিষয়ক প্রশ্ন বিস্তারিতভাবে এখানে লিখুন...' : 'Type your detailed agricultural question here...'}
          value={inputPrompt}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          disabled={loading}
        />
        <div className="chat-input-bottom-bar">
          <span className="input-shortcut-hint">
            <CornerDownLeft size={13} />
            <span>{language === 'bn' ? 'Enter চাপলে পাঠানো হবে' : 'Press Enter to send'}</span>
          </span>

          <div className="chat-action-buttons">
            <button
              type="button"
              className={`btn-chat-mic ${isListening ? 'listening' : ''}`}
              onClick={toggleListening}
              disabled={loading}
              title={isListening 
                ? (language === 'bn' ? 'শোনা বন্ধ করুন' : 'Stop Listening') 
                : (language === 'bn' ? 'ভয়েসে বাংলায় প্রশ্ন বলুন' : 'Speak your question in voice')}
            >
              {isListening ? <MicOff size={16} className="text-red" /> : <Mic size={16} />}
              <span>
                {isListening 
                  ? (language === 'bn' ? 'শুনছি... বলুন' : 'Listening...') 
                  : (language === 'bn' ? 'ভয়েস ইনপুট' : 'Voice Input')}
              </span>
            </button>

            <button 
              type="submit" 
              className="btn-chat-send" 
              disabled={loading || !inputPrompt.trim()}
            >
              {loading ? <RefreshCw className="spin" size={16} /> : <Send size={16} />}
              <span>{language === 'bn' ? 'পাঠান' : 'Send'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
