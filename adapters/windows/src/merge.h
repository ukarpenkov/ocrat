#pragma once

#include <algorithm>
#include <string>
#include <tuple>
#include <utility>
#include <vector>

namespace ocrat {

struct Word {
    std::wstring text;
    double x = 0;
    double y = 0;
    double w = 0;
    double h = 0;
    bool russian = false;
};

inline bool hasRange(const std::wstring& text, wchar_t first, wchar_t last) {
    return std::any_of(text.begin(), text.end(), [&](wchar_t c) { return c >= first && c <= last; });
}

inline bool hasCyrillic(const std::wstring& text) {
    return hasRange(text, 0x0400, 0x052F);
}

inline bool hasLatin(const std::wstring& text) {
    for (wchar_t c : text) {
        if ((c >= L'A' && c <= L'Z') || (c >= L'a' && c <= L'z') || (c >= 0x00C0 && c <= 0x024F)) return true;
    }
    return false;
}

// Higher score wins when the Russian and English engines recognize the same
// word box. Script agreement with the engine matters much more than length:
// an English engine reading Russian text produces longer Latin transliterations
// ("Aoc-ryneH" for "Доступен"), so a plain length tiebreaker picks the garbage.
inline int preference(const Word& word) {
    const bool cyr = hasCyrillic(word.text);
    const bool lat = hasLatin(word.text);
    int script = 0;
    if (!cyr && !lat) {
        script = 2000;  // digits and punctuation
    } else if (word.russian && cyr) {
        script = 4000;  // Russian engine produced Cyrillic
    } else if (!word.russian && lat && !cyr) {
        script = 3000;  // English engine produced Latin
    } else if (word.russian) {
        script = 1000;  // Russian engine produced only Latin
    } else {
        script = 500;   // English engine produced Cyrillic
    }
    return script + static_cast<int>(word.text.size());
}

// Fraction of the smaller box covered by the intersection. Two engines often
// disagree on word boundaries, so a box can be much larger than its match and
// IoU stays low; containment is what identifies the same word.
inline double overlapScore(const Word& a, const Word& b) {
    const double x1 = std::max(a.x, b.x);
    const double y1 = std::max(a.y, b.y);
    const double x2 = std::min(a.x + a.w, b.x + b.w);
    const double y2 = std::min(a.y + a.h, b.y + b.h);
    const double w = x2 - x1;
    const double h = y2 - y1;
    if (w <= 0 || h <= 0) return 0;
    const double inter = w * h;
    const double smaller = std::min(a.w * a.h, b.w * b.h);
    if (smaller <= 0) return 0;
    return inter / smaller;
}

inline bool sameLine(const std::vector<Word>& line, const Word& item) {
    double minY = line[0].y;
    double maxY = line[0].y + line[0].h;
    for (const Word& word : line) {
        minY = std::min(minY, word.y);
        maxY = std::max(maxY, word.y + word.h);
    }
    const double overlap = std::min(maxY, item.y + item.h) - std::max(minY, item.y);
    const double itemHeight = std::max(item.h, 1.0);
    const double lineHeight = std::max(maxY - minY, 1.0);
    return overlap > std::min(itemHeight, lineHeight) * 0.45;
}

inline std::wstring joinLine(std::vector<Word> words) {
    std::sort(words.begin(), words.end(), [](const Word& a, const Word& b) { return a.x < b.x; });
    std::wstring out;
    for (const Word& word : words) {
        if (out.empty()) out = word.text;
        else out += L" " + word.text;
    }
    return out;
}

inline std::wstring assemble(std::vector<Word> words) {
    const auto readingOrder = [](const Word& a, const Word& b) {
        return std::tie(a.y, a.x) < std::tie(b.y, b.x);
    };
    std::stable_sort(words.begin(), words.end(), readingOrder);
    std::vector<Word> kept;
    for (const Word& candidate : words) {
        int match = -1;
        double best = 0;
        for (int i = 0; i < static_cast<int>(kept.size()); ++i) {
            const double score = overlapScore(kept[i], candidate);
            if (score > 0.5 && score > best) {
                best = score;
                match = i;
            }
        }
        if (match < 0) {
            kept.push_back(candidate);
            continue;
        }
        if (preference(candidate) > preference(kept[match])) kept[match] = candidate;
    }
    std::stable_sort(kept.begin(), kept.end(), readingOrder);
    std::vector<std::vector<Word>> lines;
    for (const Word& word : kept) {
        if (!lines.empty() && sameLine(lines.back(), word)) lines.back().push_back(word);
        else lines.push_back({ word });
    }
    std::wstring text;
    for (auto& line : lines) {
        if (!text.empty()) text += L"\n";
        text += joinLine(std::move(line));
    }
    return text;
}

}  // namespace ocrat
