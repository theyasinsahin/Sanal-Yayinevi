import React, { useRef } from 'react';

/**
 * Erişilebilir sekme çubuğu: role=tablist, ok tuşları / Home / End ile gezinme.
 * Sekme değişince seçim hemen etkinleşir (otomatik etkinleştirme); içerik alanı `panelId` ile bağlanır.
 */
export function ProfileTabs({ tabs, active, onChange, label = 'Profil bölümleri', idPrefix = 'profile' }) {
  const refs = useRef({});
  const move = (event, index) => {
    const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const next = tabs[(keys[event.key] + tabs.length) % tabs.length];
    onChange(next.id);
    refs.current[next.id]?.focus();
  };

  return <div className="profile-tabs" role="tablist" aria-label={label}>
    {tabs.map((tab, index) => {
      const selected = tab.id === active;
      return <button
        key={tab.id}
        ref={node => { refs.current[tab.id] = node; }}
        type="button"
        role="tab"
        id={`${idPrefix}-tab-${tab.id}`}
        aria-selected={selected}
        aria-controls={`${idPrefix}-panel`}
        tabIndex={selected ? 0 : -1}
        className={`profile-tab${selected ? ' is-active' : ''}`}
        onClick={() => onChange(tab.id)}
        onKeyDown={event => move(event, index)}
      >
        <span>{tab.label}</span>
        {tab.count > 0 && <span className="profile-tab-count">{tab.count}</span>}
      </button>;
    })}
  </div>;
}

/** Bir sekmenin altındaki ikinci düzey seçim (ör. Yayınlananlar / Taslaklar). Düğme grubu, aria-pressed ile. */
export function ProfileSegments({ options, value, onChange, label }) {
  return <div className="profile-segments" role="group" aria-label={label}>
    {options.map(option => <button
      key={option.id}
      type="button"
      aria-pressed={option.id === value}
      className={`profile-segment${option.id === value ? ' is-active' : ''}`}
      onClick={() => onChange(option.id)}
    >
      {option.label}
      {option.count > 0 && <span className="profile-segment-count">{option.count}</span>}
    </button>)}
  </div>;
}
