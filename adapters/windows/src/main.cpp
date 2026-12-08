#include <windows.h>
#include <shcore.h>

#include <winrt/Windows.Data.Json.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Globalization.h>
#include <winrt/Windows.Graphics.Imaging.h>
#include <winrt/Windows.Media.Ocr.h>
#include <winrt/Windows.Storage.Streams.h>

#include <io.h>
#include <fcntl.h>
#include <stdio.h>

#include <algorithm>
#include <cstdint>
#include <iostream>
#include <stdexcept>
#include <string>
#include <string_view>
#include <tuple>
#include <utility>
#include <vector>

using namespace winrt;
using namespace Windows::Data::Json;
using namespace Windows::Globalization;
using namespace Windows::Graphics::Imaging;
using namespace Windows::Media::Ocr;
using namespace Windows::Storage::Streams;

struct Word {
    std::wstring text;
    double x = 0;
    double y = 0;
    double w = 0;
    double h = 0;
    bool russian = false;
};

struct Engines {
    OcrEngine russian{ nullptr };
    OcrEngine english{ nullptr };
    bool ready = false;
};

Engines engines;

void respond(const wchar_t* key, std::wstring_view value) {
    JsonObject response;
    response.SetNamedValue(key, JsonValue::CreateStringValue(value));
    const auto json = response.Stringify();
    std::string line;
    line.reserve(json.size() + 1);
    // Neutralino decodes each stdout chunk separately.
    constexpr char hex[] = "0123456789abcdef";
    for (wchar_t unit : json) {
        if (unit < 0x80) {
            line.push_back(static_cast<char>(unit));
        } else {
            line += "\\u";
            for (int shift = 12; shift >= 0; shift -= 4) {
                line.push_back(hex[(unit >> shift) & 0xF]);
            }
        }
    }
    std::cout << line << '\n' << std::flush;
}

bool hasRange(const std::wstring& text, wchar_t first, wchar_t last) {
    return std::any_of(text.begin(), text.end(), [&](wchar_t c) { return c >= first && c <= last; });
}

bool hasCyrillic(const std::wstring& text) {
    return hasRange(text, 0x0400, 0x052F);
}

bool hasLatin(const std::wstring& text) {
    for (wchar_t c : text) {
        if ((c >= L'A' && c <= L'Z') || (c >= L'a' && c <= L'z') || (c >= 0x00C0 && c <= 0x024F)) return true;
    }
    return false;
}

int preference(const Word& word) {
    int score = static_cast<int>(word.text.size());
    const bool cyr = hasCyrillic(word.text);
    const bool lat = hasLatin(word.text);
    if (word.russian && cyr) score += 100;
    if (!word.russian && lat) score += 100;
    if (word.russian && lat && !cyr) score -= 50;
    if (!word.russian && cyr && !lat) score -= 50;
    return score;
}

double intersectionOverUnion(const Word& a, const Word& b) {
    const double x1 = std::max(a.x, b.x);
    const double y1 = std::max(a.y, b.y);
    const double x2 = std::min(a.x + a.w, b.x + b.w);
    const double y2 = std::min(a.y + a.h, b.y + b.h);
    const double w = x2 - x1;
    const double h = y2 - y1;
    if (w <= 0 || h <= 0) return 0;
    const double inter = w * h;
    const double uni = a.w * a.h + b.w * b.h - inter;
    if (uni <= 0) return 0;
    return inter / uni;
}

bool sameLine(const std::vector<Word>& line, const Word& item) {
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

std::wstring joinLine(std::vector<Word> words) {
    std::sort(words.begin(), words.end(), [](const Word& a, const Word& b) { return a.x < b.x; });
    std::wstring out;
    for (const Word& word : words) {
        if (out.empty()) out = word.text;
        else out += L" " + word.text;
    }
    return out;
}

std::wstring assemble(std::vector<Word> words) {
    const auto readingOrder = [](const Word& a, const Word& b) {
        return std::tie(a.y, a.x) < std::tie(b.y, b.x);
    };
    std::stable_sort(words.begin(), words.end(), readingOrder);
    std::vector<Word> kept;
    for (const Word& candidate : words) {
        int match = -1;
        double best = 0;
        for (int i = 0; i < static_cast<int>(kept.size()); ++i) {
            const double score = intersectionOverUnion(kept[i], candidate);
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

void collect(OcrEngine engine, bool russian, SoftwareBitmap bitmap, std::vector<Word>& out) {
    auto result = engine.RecognizeAsync(bitmap).get();
    for (auto const& line : result.Lines()) {
        for (auto const& word : line.Words()) {
            auto rect = word.BoundingRect();
            Word item;
            item.text = word.Text().c_str();
            item.x = rect.X;
            item.y = rect.Y;
            item.w = rect.Width;
            item.h = rect.Height;
            item.russian = russian;
            if (!item.text.empty() && item.w > 0 && item.h > 0) out.push_back(std::move(item));
        }
    }
}

bool loadEngines() {
    if (engines.ready) return true;
    engines.russian = OcrEngine::TryCreateFromLanguage(Language(L"ru-RU"));
    engines.english = OcrEngine::TryCreateFromLanguage(Language(L"en-US"));
    engines.ready = engines.russian && engines.english;
    return engines.ready;
}

std::wstring longPath(std::wstring path) {
    if (path.rfind(L"\\\\?\\", 0) == 0) return path;
    if (path.size() >= 240 && path.size() > 2 && path[1] == L':') return L"\\\\?\\" + path;
    return path;
}

SoftwareBitmap decodeImage(const std::wstring& path, uint32_t limit) {
    IRandomAccessStream stream{ nullptr };
    check_hresult(CreateRandomAccessStreamOnFile(
        longPath(path).c_str(),
        static_cast<DWORD>(GENERIC_READ),
        guid_of<IRandomAccessStream>(),
        reinterpret_cast<void**>(put_abi(stream))));
    auto decoder = BitmapDecoder::CreateAsync(stream).get();
    uint32_t width = decoder.PixelWidth();
    uint32_t height = decoder.PixelHeight();
    if (width == 0 || height == 0) throw std::runtime_error("decode-failed");
    BitmapTransform transform;
    if (limit > 0 && (width > limit || height > limit)) {
        double scale = std::min(static_cast<double>(limit) / width, static_cast<double>(limit) / height);
        transform.ScaledWidth(std::max<uint32_t>(1, static_cast<uint32_t>(width * scale)));
        transform.ScaledHeight(std::max<uint32_t>(1, static_cast<uint32_t>(height * scale)));
    }
    auto bitmap = decoder.GetSoftwareBitmapAsync(
        BitmapPixelFormat::Bgra8,
        BitmapAlphaMode::Premultiplied,
        transform,
        ExifOrientationMode::RespectExifOrientation,
        ColorManagementMode::DoNotColorManage).get();
    if (!bitmap || bitmap.PixelWidth() == 0 || bitmap.PixelHeight() == 0) {
        throw std::runtime_error("decode-failed");
    }
    return bitmap;
}

void handleLine(const std::string& line) {
    hstring path;
    try {
        path = JsonObject::Parse(to_hstring(line)).GetNamedString(L"image");
    } catch (...) {
        respond(L"error", L"bad-request");
        return;
    }
    if (path.empty()) {
        respond(L"error", L"bad-request");
        return;
    }
    try {
        if (!loadEngines()) {
            respond(L"error", L"language-missing");
            return;
        }
        uint32_t limit = OcrEngine::MaxImageDimension();
        SoftwareBitmap bitmap{ nullptr };
        try {
            bitmap = decodeImage(std::wstring(path.c_str(), path.size()), limit);
        } catch (...) {
            respond(L"error", L"decode-failed");
            return;
        }
        std::vector<Word> words;
        collect(engines.english, false, bitmap, words);
        collect(engines.russian, true, bitmap, words);
        respond(L"text", assemble(std::move(words)));
    } catch (...) {
        respond(L"error", L"ocr-failed");
    }
}

int main() {
    _setmode(_fileno(stdin), _O_BINARY);
    _setmode(_fileno(stdout), _O_BINARY);
    init_apartment(apartment_type::multi_threaded);
    std::string line;
    while (std::getline(std::cin, line)) {
        if (!line.empty()) handleLine(line);
    }
    engines = {};
    uninit_apartment();
    return 0;
}
