// Host-side regression test for adapters/windows/src/merge.h.
// Build: c++ -std=c++20 -I adapters/windows/src adapters/windows/tests/merge_test.cpp -o /tmp/merge_test

#include <cstdlib>
#include <iostream>
#include <string>
#include <vector>

#include "merge.h"

using ocrat::Word;
using ocrat::assemble;
using ocrat::preference;

namespace {

int failures = 0;

Word word(const wchar_t* text, bool russian, double x, double y, double w = 40, double h = 16) {
    Word item;
    item.text = text;
    item.russian = russian;
    item.x = x;
    item.y = y;
    item.w = w;
    item.h = h;
    return item;
}

void expect(bool ok, const char* name) {
    if (!ok) {
        ++failures;
        std::cout << "FAIL: " << name << "\n";
    } else {
        std::cout << "ok: " << name << "\n";
    }
}

void expectText(const std::wstring& actual, const std::wstring& expected, const char* name) {
    if (actual != expected) {
        ++failures;
        std::cout << "FAIL: " << name << "\n";
        std::wcout << L"  expected: [" << expected << L"]\n";
        std::wcout << L"  actual:   [" << actual << L"]\n";
    } else {
        std::cout << "ok: " << name << "\n";
    }
}

}  // namespace

int main() {
    // A longer Latin hallucination from the English engine must not beat the
    // shorter Cyrillic word from the Russian engine on the same box.
    const auto cyrillic = word(L"Доступен", true, 0, 0);
    const auto latinGarbage = word(L"Aoc-ryneH", false, 0, 0);
    expect(preference(cyrillic) > preference(latinGarbage),
           "Cyrillic beats longer Latin garbage");
    expect(preference(word(L"сервер.", true, 0, 0)) > preference(word(L"cepBep.", false, 0, 0)),
           "equal-length Cyrillic beats Latin garbage");
    expect(preference(word(L"сервер", true, 0, 0)) > preference(word(L"cepеep", false, 0, 0)),
           "mixed-script English garbage loses to Cyrillic");

    // A real Latin word should come from the English engine, not from a
    // Latin-only reading by the Russian engine.
    expect(preference(word(L"Windows", false, 0, 0)) > preference(word(L"Wmdows", true, 0, 0)),
           "English Latin beats Russian-engine Latin");
    // When the engines disagree on script, Cyrillic wins: the English engine
    // cannot reliably read Cyrillic, while the Russian engine can read Latin.
    expect(preference(word(L"Виндоус", true, 0, 0)) > preference(word(L"Windows", false, 0, 0)),
           "Cyrillic conflicts resolve to Cyrillic");

    // Reproduce the screenshot: every Russian word also has an English
    // hallucination on the same box. English words are collected first, as in
    // main.cpp.
    std::vector<Word> words;
    words.push_back(word(L"Aoc-ryneH", false, 0, 0, 90));
    words.push_back(word(L"HOBbli", false, 120, 0, 60));
    words.push_back(word(L"cepBep.", false, 190, 0, 70));
    words.push_back(word(L"L106aeneH", false, 0, 24, 90));
    words.push_back(word(L"HOBSIVi", false, 100, 24, 70));
    words.push_back(word(L"cepeeep", false, 180, 24, 70));
    words.push_back(word(L"1.", false, 260, 24, 20));
    words.push_back(word(L"noxanyicra,", false, 290, 24, 110));

    words.push_back(word(L"Доступен", true, 0, 0, 90));
    words.push_back(word(L"новый", true, 120, 0, 60));
    words.push_back(word(L"сервер.", true, 190, 0, 70));
    words.push_back(word(L"Добавлен", true, 0, 24, 90));
    words.push_back(word(L"новый", true, 100, 24, 70));
    words.push_back(word(L"сервер", true, 180, 24, 70));
    words.push_back(word(L"1.", true, 260, 24, 20));
    words.push_back(word(L"Пожалуйста,", true, 290, 24, 110));

    expectText(assemble(words),
               L"Доступен новый сервер.\nДобавлен новый сервер 1. Пожалуйста,",
               "screenshot scenario returns Russian text");

    // Words recognized by only one engine must be preserved, and Latin words
    // in a Russian line must stay Latin.
    std::vector<Word> mixed;
    mixed.push_back(word(L"Проверка", true, 0, 0, 80));
    mixed.push_back(word(L"Windows", false, 90, 0, 60));
    mixed.push_back(word(L"Windows", true, 90, 0, 60));  // Russian engine reads it as Latin too
    expectText(assemble(mixed), L"Проверка Windows", "mixed Russian/Latin line");

    // Two lines where the English engine only found garbage and the Russian
    // engine found an extra word.
    std::vector<Word> partial;
    partial.push_back(word(L"npuBem", false, 0, 0, 60));
    partial.push_back(word(L"Привет", true, 0, 0, 60));
    partial.push_back(word(L"мир", true, 70, 0, 40));
    expectText(assemble(partial), L"Привет мир", "single-engine words survive");

    // Different word segmentation across engines: a larger English garbage
    // box covering the Cyrillic word must still be deduplicated even though
    // the intersection over union is below 0.5.
    std::vector<Word> shifted;
    shifted.push_back(word(L"cepBep", false, 0, 0, 120, 24));
    shifted.push_back(word(L"сервер", true, 0, 0, 70, 16));
    expectText(assemble(shifted), L"сервер", "containment deduplicates shifted boxes");

    // Pure digits/punctuation are taken once.
    std::vector<Word> numbers;
    numbers.push_back(word(L"2026", false, 0, 0, 40));
    numbers.push_back(word(L"2026", true, 0, 0, 40));
    expectText(assemble(numbers), L"2026", "numbers are not duplicated");

    std::cout << (failures == 0 ? "ALL PASSED\n" : "FAILED\n");
    return failures == 0 ? EXIT_SUCCESS : EXIT_FAILURE;
}
