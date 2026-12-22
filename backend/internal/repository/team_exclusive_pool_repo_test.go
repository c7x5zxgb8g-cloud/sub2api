package repository

import (
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/stretchr/testify/require"
)

func TestTeamExclusivePoolNamingHelpers(t *testing.T) {
	require.Equal(t, "Alpha · Claude", teamExclusiveGroupName("Alpha", "anthropic"))
	require.Equal(t, "Alpha · Codex", teamExclusiveGroupName("Alpha", "openai"))
	require.Equal(t, "Alpha · Gemini", teamExclusiveGroupName("Alpha", "gemini"))

	require.Equal(t, "Alpha (#42)", fallbackTeamExclusiveName("Alpha", 42))
	require.Equal(t, "Alpha (#42) · Claude", fallbackTeamExclusiveGroupName("Alpha", 42, "anthropic"))
	require.Equal(t, "Alpha (#42) · Codex", fallbackTeamExclusiveGroupName("Alpha", 42, "openai"))
	require.Equal(t, "Alpha (#42) · Gemini", fallbackTeamExclusiveGroupName("Alpha", 42, "gemini"))

	longName := strings.Repeat("团", 120)
	gName := teamExclusiveGroupName(longName, "openai")
	require.LessOrEqual(t, utf8.RuneCountInString(gName), 100)
	require.True(t, strings.HasSuffix(gName, " · Codex"))

	fbName := fallbackTeamExclusiveGroupName(longName, 99, "anthropic")
	require.LessOrEqual(t, utf8.RuneCountInString(fbName), 100)
	require.True(t, strings.HasSuffix(fbName, " (#99) · Claude"))
}
