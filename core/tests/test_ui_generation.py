from framework.builder.workflow import GraphBuilder
from framework.graph.goal import Goal, SuccessCriterion
from framework.graph.node import NodeSpec
from framework.ui.generator import UIGenerator
from framework.utils.generation import export_complete_agent


def test_ui_generator_files_created(tmp_path):
    """Test that UIGenerator creates all expected files with correct replacements."""
    agent_path = tmp_path / "test_agent"
    agent_path.mkdir()

    # Create a dummy agent.py so the generator has something to look at
    # (if it cared, which it doesn't currently)
    (agent_path / "agent.py").write_text("# dummy")

    generator = UIGenerator()
    generator.generate(agent_path, "test_agent", "Test Agent UI")

    # Check core files
    assert (agent_path / "run_ui.sh").exists()
    assert (agent_path / "ui" / "server.py").exists()
    assert (agent_path / "ui" / "static" / "index.html").exists()
    assert (agent_path / "ui" / "static" / "styles.css").exists()
    assert (agent_path / "ui" / "static" / "app.js").exists()

    # Check replacements in server.py
    server_content = (agent_path / "ui" / "server.py").read_text()
    assert "test_agent" in server_content
    assert "Test Agent UI" in server_content

    # Check replacements in index.html
    html_content = (agent_path / "ui" / "static" / "index.html").read_text()
    assert "Test Agent UI" in html_content
    assert "T" in html_content  # Logo char


def test_export_complete_agent_integration(tmp_path):
    """Test the full export flow including UI generation."""
    export_dir = tmp_path / "exports"
    agent_name = "integration_test_agent"
    agent_path = export_dir / agent_name

    # 1. Setup Builder
    builder = GraphBuilder(agent_name, storage_path=tmp_path / "builds")

    goal = Goal(
        id="test-goal",
        name="Test Goal",
        description="Testing export",
        success_criteria=[
            SuccessCriterion(id="sc1", description="Success", metric="accuracy", target=1.0)
        ],
    )
    builder.set_goal(goal)
    builder.approve("Goal ok")

    node = NodeSpec(
        id="node1",
        name="Node 1",
        description="A test node",
        node_type="llm_generate",
        system_prompt="test",
        input_keys=["in"],
        output_keys=["out"],
    )
    builder.add_node(node)
    builder.approve("Node ok")

    # Get to approved state
    builder.final_approve("Ready")

    # 2. Export
    export_complete_agent(
        builder, agent_path, generate_ui=True, agent_title="Custom Integration Title"
    )

    # 3. Verify
    assert (agent_path / "agent.py").exists()
    assert (agent_path / "run_ui.sh").exists()
    assert (agent_path / "ui" / "server.py").exists()

    # Verify agent.py contains the default_agent runner
    agent_code = (agent_path / "agent.py").read_text()
    assert "default_agent = AgentRunner(" in agent_code
    assert "Custom Integration Title" in (agent_path / "ui" / "static" / "index.html").read_text()
